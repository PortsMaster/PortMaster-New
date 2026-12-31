function love.conf(t)
  t.identity = "carmen_port"
  t.version = "11.5"
  t.window.title = "Where in the World is Carmen Sandiego (port)"
  -- On PortMaster handhelds the launcher sets CARMEN_PM=1: fill the device screen. On a PC: resizable window.
  if os.getenv("CARMEN_PM") then
    t.window.fullscreen = true
    t.window.fullscreentype = "desktop"
  else
    t.window.width = 840
    t.window.height = 630
    t.window.resizable = true
  end
  t.window.vsync = 1
  t.modules.physics = false
  t.modules.video = false
  t.modules.audio = true
  t.modules.sound = true
  t.modules.touch = false
  t.modules.thread = false
end
