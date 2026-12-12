"""Rewrite Python 2 int/int '/' operators to '//' in Stringrolled's gamelib, in place.

Uses divsites.py's static classification: FLOAT and INTARG (direct int() argument, identical result
for the non-negative coordinates the game uses) keep '/'; INT and the reviewed ??? sites become '//',
except the float physics/scroll expressions in KEEP.
"""
import ast, io, sys, tokenize
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from divsites import kind

KEEP = ('max_acceleration_x', 'scroll_x * 100', 'scroll_y * 100')

for p in sys.argv[1:]:
    src = open(p, encoding='latin-1', newline='').read()
    tree = ast.parse(src)
    inint = {id(c.args[0]) for c in ast.walk(tree)
             if isinstance(c, ast.Call) and isinstance(c.func, ast.Name) and c.func.id == 'int' and len(c.args) == 1}
    want = []
    for n in ast.walk(tree):
        if isinstance(n, ast.BinOp) and isinstance(n.op, ast.Div): l, r = n.left, n.right
        elif isinstance(n, ast.AugAssign) and isinstance(n.op, ast.Div): l, r = n.target, n.value
        else: continue
        a, b = kind(l), kind(r)
        if 'float' in (a, b): continue
        if not (a == b == 'int') and id(n) in inint: continue
        if any(k in ast.unparse(l) for k in KEEP): continue
        want.append(((l.end_lineno, l.end_col_offset), (r.lineno, r.col_offset)))
    toks = [t for t in tokenize.generate_tokens(io.StringIO(src).readline)
            if t.type == tokenize.OP and t.string in ('/', '/=')]
    lines = src.splitlines(keepends=True)
    edits = set()
    for lo, hi in want:
        hit = [t.start for t in toks if lo <= t.start < hi]
        assert len(hit) == 1, (p, lo, hi, hit)
        edits.add(hit[0])
    for row, col in sorted(edits, reverse=True):
        lines[row - 1] = lines[row - 1][:col] + '/' + lines[row - 1][col:]
    open(p, 'w', encoding='latin-1', newline='').write(''.join(lines))
    print(p, len(edits))
