# Minimal pygame stand-in for running Stringrolled's game logic headless (py2 and py3).
class _Sound(object):
    def __init__(self, *a, **k): pass
    def play(self, *a, **k): pass
    def set_volume(self, *a, **k): pass
    def stop(self, *a, **k): pass
class _Music(object):
    def load(self, *a, **k): pass
    def play(self, *a, **k): pass
    def stop(self, *a, **k): pass
class _Mixer(object):
    Sound = _Sound
    music = _Music()
    def init(self, *a, **k): pass
class _Time(object):
    def get_ticks(self): return 0
    def wait(self, *a): pass
mixer = _Mixer()
time = _Time()
