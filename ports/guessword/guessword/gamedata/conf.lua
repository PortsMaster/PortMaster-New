function love.conf(t)
    t.identity = "GuessWord"   -- save folder name
    t.version = "11.5"
    t.window.title = "Guess Word"
    t.window.width = 640
    t.window.height = 480
    t.window.resizable = true
    t.window.vsync = 1
    t.modules.physics = false
    t.modules.video = false
end
