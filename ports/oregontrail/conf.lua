function love.conf(t)
  t.identity = "oregontrail"
  t.version = "11.5"
  t.console = false
  t.window.title = "The Oregon Trail"
  t.window.width = 640
  t.window.height = 480
  t.window.fullscreen = true
  t.window.fullscreentype = "desktop"
  t.window.vsync = 1
  t.window.resizable = false
  local windowed = os.getenv("OREGON_WINDOWED") == "1"
  for _, a in ipairs(arg or {}) do if a == "--windowed" then windowed = true end end
  if windowed then t.window.fullscreen = false end
  t.modules.physics = false
  t.modules.video = false
  t.modules.touch = false
  t.modules.thread = false
end
