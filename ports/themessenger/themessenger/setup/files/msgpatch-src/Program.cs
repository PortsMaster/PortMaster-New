// The Messenger's own assembly patch (portmaster-unity: a port's own assembly patch).
//   msgpatch <managed> <out>: reads <managed>/Assembly-CSharp.dll, writes <out>/Assembly-CSharp.dll.
// button-sprite-names: InputManager.GetButtonSpriteNameForAction returns Rewired's element name, which
// the game uses as the sprite's name in its TextMeshPro sprite assets (XboxButtons...). On Android,
// Rewired's Xbox Wireless Controller map names the two middle buttons View and Menu, where the
// Windows maps (and the sprite assets) say Back and Start: the prompt then showed the raw tag
// <sprite="XboxButtons" name="Menu">. The returned name now goes through PmSpriteName first.
// save-newlines: SaveLoadStandalone writes SaveGame.txt with WriteLine, its text XORed with 129, and
// Load removes the XORed "\r\n" ("\u008c\u008b") before JsonUtility reads it. On Linux and Android
// WriteLine ends the line with "\n" alone: its "\u008b" stayed after the JSON, JsonUtility refused
// it, the PlayerPrefs copy (lost when the game is closed by the exit hotkey) was tried and the game
// started with no save. Save's writers now end the line with "\r\n" as on Windows (the file is the
// same as the PC's, and a PC save copied over loads), and Load also removes a lone "\u008b" (saves
// written before this patch).
using System;
using System.IO;
using System.Linq;
using Mono.Cecil;
using Mono.Cecil.Cil;

static class P
{
    static int Main(string[] a)
    {
        if (a.Length != 2) { Console.Error.WriteLine("usage: msgpatch <managed> <out>"); return 2; }
        string src = Path.Combine(a[0], "Assembly-CSharp.dll"), dst = Path.Combine(a[1], "Assembly-CSharp.dll");
        var res = new DefaultAssemblyResolver();
        res.AddSearchDirectory(a[0]);
        var asm = AssemblyDefinition.ReadAssembly(src, new ReaderParameters { AssemblyResolver = res, ReadingMode = ReadingMode.Immediate });
        var mod = asm.MainModule;
        var im = mod.GetType("InputManager");
        var m = im?.Methods.FirstOrDefault(x => x.Name == "GetButtonSpriteNameForAction" && x.Parameters.Count == 3);
        if (m == null || !m.HasBody) { Console.WriteLine("FAIL button-sprite-names: no InputManager.GetButtonSpriteNameForAction(string, ControllerType, int)"); return 1; }
        var calls = m.Body.Instructions.Where(i => (i.OpCode == OpCodes.Callvirt || i.OpCode == OpCodes.Call)
            && i.Operand is MethodReference r && r.Name == "get_elementIdentifierName").ToList();
        if (calls.Count != 1) { Console.WriteLine($"FAIL button-sprite-names: {calls.Count} reads of elementIdentifierName in GetButtonSpriteNameForAction (1 expected)"); return 1; }
        if (im.Methods.Any(x => x.Name == "PmSpriteName")) { Console.WriteLine("FAIL button-sprite-names: already patched"); return 1; }

        // static string PmSpriteName(string n) { if (n == "Menu") return "Start"; if (n == "View") return "Back"; return n; }
        var str = mod.TypeSystem.String;
        var fn = new MethodDefinition("PmSpriteName", MethodAttributes.Private | MethodAttributes.Static | MethodAttributes.HideBySig, str);
        fn.Parameters.Add(new ParameterDefinition("n", ParameterAttributes.None, str));
        var eq = mod.ImportReference(new MethodReference("op_Equality", mod.TypeSystem.Boolean, str) { HasThis = false,
            Parameters = { new ParameterDefinition(str), new ParameterDefinition(str) } });
        var il = fn.Body.GetILProcessor();
        foreach (var (from, to) in new[] { ("Menu", "Start"), ("View", "Back") })
        {
            var next = il.Create(OpCodes.Nop);
            il.Emit(OpCodes.Ldarg_0); il.Emit(OpCodes.Ldstr, from); il.Emit(OpCodes.Call, eq);
            il.Emit(OpCodes.Brfalse, next);
            il.Emit(OpCodes.Ldstr, to); il.Emit(OpCodes.Ret);
            il.Append(next);
        }
        il.Emit(OpCodes.Ldarg_0); il.Emit(OpCodes.Ret);
        im.Methods.Add(fn);
        m.Body.GetILProcessor().InsertAfter(calls[0], Instruction.Create(OpCodes.Call, fn));
        if (!PatchSave(mod)) return 1;
        Directory.CreateDirectory(a[1]);
        asm.Write(dst);
        Console.WriteLine("ok   save-newlines: Assembly-CSharp.dll: SaveLoadStandalone.Save: SaveGame.txt's line ends \\r\\n (as on Windows); SaveLoadStandalone.Load: a lone XORed \\n removed too");
        Console.WriteLine("ok   button-sprite-names: Assembly-CSharp.dll: InputManager.GetButtonSpriteNameForAction: Rewired's Menu -> Start, View -> Back (the XboxButtons sprites' names)");
        return 0;
    }

    static bool PatchSave(ModuleDefinition mod)
    {
        var t = mod.GetType("SaveLoadStandalone");
        var save = t?.Methods.FirstOrDefault(x => x.Name == "Save" && x.Parameters.Count == 1 && x.HasBody);
        var load = t?.Methods.FirstOrDefault(x => x.Name == "Load" && x.Parameters.Count == 0 && x.HasBody);
        if (save == null || load == null) { Console.WriteLine("FAIL save-newlines: no SaveLoadStandalone.Save(SaveGame) / Load()"); return false; }
        var ctors = save.Body.Instructions.Where(i => i.OpCode == OpCodes.Newobj && i.Operand is MethodReference r
            && r.DeclaringType.FullName == "System.IO.StreamWriter").ToList();
        if (ctors.Count != 2) { Console.WriteLine($"FAIL save-newlines: {ctors.Count} StreamWriters in Save (2 expected)"); return false; }
        var sw = ((MethodReference)ctors[0].Operand).DeclaringType;
        var tw = new TypeReference("System.IO", "TextWriter", mod, sw.Scope);
        var setNl = mod.ImportReference(new MethodReference("set_NewLine", mod.TypeSystem.Void, tw) { HasThis = true,
            Parameters = { new ParameterDefinition(mod.TypeSystem.String) } });
        var sil = save.Body.GetILProcessor();
        foreach (var c in ctors)
        {   // new StreamWriter(path, false) -> dup; ldstr "\r\n"; callvirt TextWriter::set_NewLine
            var i3 = Instruction.Create(OpCodes.Callvirt, setNl);
            var i2 = Instruction.Create(OpCodes.Ldstr, "\r\n");
            var i1 = Instruction.Create(OpCodes.Dup);
            sil.InsertAfter(c, i3); sil.InsertAfter(c, i2); sil.InsertAfter(c, i1);
        }
        var rep = load.Body.Instructions.Where(i => i.OpCode == OpCodes.Ldstr && (string)i.Operand == "\u008c\u008b").ToList();
        if (rep.Count != 1 || !(rep[0].Next?.Next?.Operand is MethodReference rr) || rr.Name != "Replace")
        { Console.WriteLine("FAIL save-newlines: Load's Replace(\"\\u008c\\u008b\", \"\") not found"); return false; }
        var replaceCall = rep[0].Next.Next;
        var lil = load.Body.GetILProcessor();
        // ... .Replace("\u008c\u008b", "") -> .Replace("\u008b", "")
        var j3 = Instruction.Create(OpCodes.Callvirt, (MethodReference)replaceCall.Operand);
        var j2 = Instruction.Create(OpCodes.Ldstr, "");
        var j1 = Instruction.Create(OpCodes.Ldstr, "\u008b");
        lil.InsertAfter(replaceCall, j3); lil.InsertAfter(replaceCall, j2); lil.InsertAfter(replaceCall, j1);
        return true;
    }
}
