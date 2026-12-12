"""List every '/' in the given files with a static guess: FLOAT (keep '/'), INT ('//'), INTARG (direct int() argument, keep '/') or ??? (review)."""
import ast, sys

def kind(n):
    if isinstance(n, ast.Constant):
        return 'float' if isinstance(n.value, float) else 'int' if isinstance(n.value, int) else '?'
    if isinstance(n, ast.Call) and isinstance(n.func, ast.Name):
        return {'int': 'int', 'float': 'float', 'len': 'int'}.get(n.func.id, '?')
    if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and isinstance(n.func.value, ast.Name) and n.func.value.id == 'math':
        return 'float'
    if isinstance(n, ast.UnaryOp):
        return kind(n.operand)
    if isinstance(n, ast.BinOp):
        a, b = kind(n.left), kind(n.right)
        if isinstance(n.op, ast.Div):
            return 'float' if 'float' in (a, b) else '?'
        if 'float' in (a, b): return 'float'
        if a == b == 'int': return 'int'
        return '?'
    return '?'

def main():
  for p in sys.argv[1:]:
      src = open(p, encoding='latin-1').read()
      tree = ast.parse(src)
      inint = set()
      for c in ast.walk(tree):
          if isinstance(c, ast.Call) and isinstance(c.func, ast.Name) and c.func.id == 'int' and len(c.args) == 1:
              inint.add(id(c.args[0]))
      for n in ast.walk(tree):
          op = None
          if isinstance(n, ast.BinOp) and isinstance(n.op, ast.Div): l, r = n.left, n.right
          elif isinstance(n, ast.AugAssign) and isinstance(n.op, ast.Div): l, r = n.target, n.value
          else: continue
          a, b = kind(l), kind(r)
          g = 'FLOAT' if 'float' in (a, b) else 'INT' if a == b == 'int' else 'INTARG' if id(n) in inint else '???'
          print('%s:%d:%d %s  %s / %s' % (p, n.lineno, n.col_offset, g, ast.unparse(l), ast.unparse(r)))

if __name__ == '__main__':
    main()
