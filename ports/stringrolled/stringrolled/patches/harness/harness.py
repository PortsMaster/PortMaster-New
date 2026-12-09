# Usage: harness.py <dir containing gamelib> <frames per segment>
# Runs init_game + step() with scripted input from the start, then respawns at every checkpoint
# (save_game + continue_game, the game's own path) and runs again. Prints object state every frame.
# Writes data/game.sav in the given tree: run it on a copy.
import sys
sys.path.insert(0, sys.argv[1])
import random
from gamelib import game

class G(object):
    sprites = 0
    sprite_x = [0] * 256
    sprite_y = [0] * 256
    sprite_c = [0] * 256
    sprite_s = [0] * 256
    scroll_x = 0.0
    scroll_y = 0.0

seed = [12345]
def rnd(n):
    seed[0] = (seed[0] * 1103515245 + 12345) & 0x7fffffff
    return (seed[0] >> 8) % n

level = game.load_level()
mygame = game.init_game(level)
graphics = G()
pad = game.gamepad_data()
random.seed(1)
per = int(sys.argv[2])
w = level.width
checkpoints = [(i % w * 16, i // w * 16) for i, v in enumerate(level.object_) if v == 2]
starts = [None] + checkpoints
frames = per * len(starts)
seg = 0
keys = {}
f = 0
while f < frames:
    if f % per == 0 and starts[f // per] is not None:
        x, y = starts[f // per]
        game.save_game(x, y, mygame)
        game.continue_game(mygame, level)
        mygame.cat_dead = mygame.princess_dead = mygame.ball_dead = 0
        mygame.dead = 0
    if seg <= 0:
        seg = 20 + rnd(150)
        d = rnd(10)
        keys = {'left': d < 6, 'right': 6 <= d < 8, 'jump': rnd(3) == 0,
                'throw': rnd(5) == 0, 'tab': rnd(12) == 0, 'down': rnd(10) == 0}
    seg -= 1
    if keys['jump'] and rnd(20) == 0:
        keys['jump'] = False
    elif not keys['jump'] and rnd(25) == 0:
        keys['jump'] = True
    t = 16 + (f % 7)
    mygame.time = t
    pad.left = int(keys['left'])
    pad.right = 0 if pad.left else int(keys['right'])
    pad.up = int(keys['jump'])
    pad.down = int(keys['down'])
    pad.toggle = 2 if (keys['tab'] and pad.toggle != 0) else int(keys['tab'])
    keys['tab'] = False if pad.toggle == 2 else keys['tab']
    pad.jump = 2 if (keys['jump'] and pad.jump != 0) else int(keys['jump'])
    pad.throw = 2 if (keys['throw'] and pad.throw != 0) else int(keys['throw'])
    game.step(t, pad, mygame, level, graphics)
    c, p, b = mygame.cat, mygame.princess, mygame.ball
    print("%d %r %r %r %r %r %r %r %r %r %d %d %d %r %r %r" % (f, c.x, c.y, p.x, p.y, b.x, b.y,
          c.speed_x, c.speed_y, b.speed_x, mygame.object_s, mygame.character, mygame.carrying_ball,
          graphics.scroll_x, graphics.scroll_y,
          [graphics.sprite_c[i] for i in range(graphics.sprites)][:40]))
    graphics.sprites = 0
    f += 1
