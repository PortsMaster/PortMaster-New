script = $RGSS_SCRIPTS.find { |entry| entry[0] == 78367398 && entry[1] == 'Event Pop Ups' }
raise 'Hello Charlotte: Event Pop Ups script not found; check your game version' unless script

original = 'self.bitmap.font.shadow = 20'
fixed = 'self.bitmap.font.shadow = true'
if script[3].include?(original)
  script[3] = script[3].sub(original, fixed)
elsif !script[3].include?(fixed)
  raise 'Hello Charlotte: unsupported Event Pop Ups script; check your game version'
end
