// goosewarm.dll: the shaders of the game's moving things compiled while its world loads, not when one first comes into view.
// Unity compiles a shader variant the first time it is drawn. The village is drawn while the world loads, but the variants
// for moving objects (lit by light probes) come up in play: on a 1 GB handheld one took 4 - 8 s, as the GPU driver's
// compiler had been pushed out of memory meanwhile. ua_host loads this (port.env: UA_PROBE, UA_PROBE_DLL); when level2 has
// loaded, before its first frame, every loaded material's variants go through one ShaderVariantCollection.WarmUp. Later
// launches take the compiled programs from Unity's cache. Built as the README says.
using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.SceneManagement;

public static class UAProbe
{
    static readonly string[] NoLight = { }, Sun = { "DIRECTIONAL" }, SunAndProbes = { "DIRECTIONAL", "LIGHTPROBE_SH" };

    public static void Run(string facts)
    {
        SceneManager.sceneLoaded += (scene, mode) => { if (IsWorld(scene)) Warm(); };
        for (int i = 0; i < SceneManager.sceneCount; i++)
            if (SceneManager.GetSceneAt(i).isLoaded && IsWorld(SceneManager.GetSceneAt(i))) Warm();
    }

    static bool IsWorld(Scene s) { return s.name == SceneList.mainScene || s.path == SceneList.mainScene; }

    static void Warm()
    {
        float t = Time.realtimeSinceStartup;
        var all = new ShaderVariantCollection();
        foreach (Material m in Resources.FindObjectsOfTypeAll<Material>()) {
            if (m.shader == null) continue;
            Add(all, m, PassType.Normal, NoLight);
            Add(all, m, PassType.ForwardBase, Sun);
            Add(all, m, PassType.ForwardBase, SunAndProbes);
        }
        all.WarmUp();
        Debug.Log("[goosewarm] " + all.variantCount + " shader variants of " + all.shaderCount + " shaders, " +
                  (int)((Time.realtimeSinceStartup - t) * 1000) + " ms");
    }

    static void Add(ShaderVariantCollection all, Material m, PassType pass, string[] light)
    {
        var keywords = new List<string>(m.shaderKeywords);
        keywords.AddRange(light);
        try { all.Add(new ShaderVariantCollection.ShaderVariant(m.shader, pass, keywords.ToArray())); }
        catch (ArgumentException) { }       // the shader has no such pass or variant
    }
}
