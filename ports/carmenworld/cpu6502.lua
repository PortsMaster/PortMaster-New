-- Minimal 6502 that runs the game's own song routine and returns speaker toggle deltas.
local bit = require("bit")
local band, bor, bxor, rsh, lsh = bit.band, bit.bor, bit.bxor, bit.rshift, bit.lshift

local OPS = {}
for name, list in ([[
ADC imm69 zp65 zpx75 abs6D absx7D absy79 indx61 indy71;AND imm29 zp25 zpx35 abs2D absx3D absy39 indx21 indy31;
ASL acc0A zp06 zpx16 abs0E absx1E;BCC rel90;BCS relB0;BEQ relF0;BMI rel30;BNE relD0;BPL rel10;BVC rel50;BVS rel70;
BIT zp24 abs2C;CLC imp18;CLD impD8;CLI imp58;CLV impB8;CMP immC9 zpC5 zpxD5 absCD absxDD absyD9 indxC1 indyD1;
CPX immE0 zpE4 absEC;CPY immC0 zpC4 absCC;DEC zpC6 zpxD6 absCE absxDE;DEX impCA;DEY imp88;
EOR imm49 zp45 zpx55 abs4D absx5D absy59 indx41 indy51;INC zpE6 zpxF6 absEE absxFE;INX impE8;INY impC8;
JMP abs4C ind6C;JSR abs20;LDA immA9 zpA5 zpxB5 absAD absxBD absyB9 indxA1 indyB1;LDX immA2 zpA6 zpyB6 absAE absyBE;
LDY immA0 zpA4 zpxB4 absAC absxBC;LSR acc4A zp46 zpx56 abs4E absx5E;NOP impEA;
ORA imm09 zp05 zpx15 abs0D absx1D absy19 indx01 indy11;PHA imp48;PHP imp08;PLA imp68;PLP imp28;
ROL acc2A zp26 zpx36 abs2E absx3E;ROR acc6A zp66 zpx76 abs6E absx7E;RTS imp60;SBC immE9 zpE5 zpxF5 absED absxFD absyF9 indxE1 indyF1;
SEC imp38;STA zp85 zpx95 abs8D absx9D absy99 indx81 indy91;STX zp86 zpy96 abs8E;STY zp84 zpx94 abs8C;
TAX impAA;TAY impA8;TSX impBA;TXA imp8A;TXS imp9A;TYA imp98]]):gsub("\n", ""):gmatch("(%u%u%u) ([^;]+)") do
  for mode, hex in list:gmatch("(%l+)(%x%x)") do OPS[tonumber(hex, 16)] = {name, mode} end
end
local SIZE = {imm=2, zp=2, zpx=2, zpy=2, indx=2, indy=2, abs=3, absx=3, absy=3}

return function(code, entry, a0, y0)
  local ram, ev, cyc = {}, {}, 0
  for i = 0, 65535 do ram[i] = 0 end
  for i = 1, #code do ram[0x6000 + i - 1] = code:byte(i) end
  ram[0x18] = 1
  local A, X, Y, S, pc = a0, 0, y0, 255, entry
  local C, Z, I, D, V, N = 0, 0, 0, 0, 0, 0
  local function rd(a) a = a % 65536; if a == 0xC030 then ev[#ev+1] = cyc; return 0 end; return ram[a] end
  local function wr(a, v) a = a % 65536; if a == 0xC030 then ev[#ev+1] = cyc; return end; ram[a] = v % 256 end
  local function rd16(a) return rd(a) + rd(a+1)*256 end
  local function push(v) wr(256 + S, v); S = (S-1) % 256 end
  local function pull() S = (S+1) % 256; return rd(256 + S) end
  local function nz(v) v = v % 256; Z = v == 0 and 1 or 0; N = rsh(v, 7); return v end
  local function getp() return 48 + C + Z*2 + I*4 + D*8 + V*64 + N*128 end
  local function setp(p)
    C, Z, I, D = band(p,1), band(rsh(p,1),1), band(rsh(p,2),1), band(rsh(p,3),1)
    V, N = band(rsh(p,6),1), rsh(p,7)
  end
  local function add(v)
    local r = A + v + C
    V = band(bxor(A, r), bxor(v, r), 128) ~= 0 and 1 or 0
    C = r > 255 and 1 or 0
    A = nz(r)
  end
  local function cmp(r, v) C = r >= v and 1 or 0; nz(r - v) end
  local function shift(m, v)
    local c = C
    if m == "ASL" or m == "ROL" then C = rsh(v, 7); return nz(v*2 + (m == "ROL" and c or 0)) end
    C = v % 2
    return nz(rsh(v, 1) + (m == "ROR" and c*128 or 0))
  end
  local IMP = {
    CLC=function() C=0 end, SEC=function() C=1 end, CLD=function() D=0 end, CLI=function() I=0 end,
    CLV=function() V=0 end, NOP=function() end,
    DEX=function() X=nz(X-1) end, DEY=function() Y=nz(Y-1) end, INX=function() X=nz(X+1) end, INY=function() Y=nz(Y+1) end,
    TAX=function() X=nz(A) end, TAY=function() Y=nz(A) end, TXA=function() A=nz(X) end, TYA=function() A=nz(Y) end,
    TSX=function() X=nz(S) end, TXS=function() S=X end, PHA=function() push(A) end, PHP=function() push(getp()) end,
    PLA=function() A=nz(pull()) end, PLP=function() setp(pull()) end }
  local EA = {
    imm=function() return pc+1 end, zp=function() return rd(pc+1) end,
    zpx=function() return (rd(pc+1)+X)%256 end, zpy=function() return (rd(pc+1)+Y)%256 end,
    abs=function() return rd16(pc+1) end, absx=function() return (rd16(pc+1)+X)%65536 end,
    absy=function() return (rd16(pc+1)+Y)%65536 end,
    indx=function() local z=(rd(pc+1)+X)%256; return rd(z)+rd((z+1)%256)*256 end,
    indy=function() local z=rd(pc+1); return (rd(z)+rd((z+1)%256)*256+Y)%65536 end }
  push(0xFF); push(0xEF)
  for _ = 1, 3000000 do
    if pc == 0xFFF0 then break end
    local op = assert(OPS[rd(pc)], "bad opcode in song routine")
    local m, mode = op[1], op[2]
    if mode == "rel" then
      local off = rd(pc+1); if off > 127 then off = off - 256 end
      local take
      if m=="BCC" then take=C==0 elseif m=="BCS" then take=C==1 elseif m=="BEQ" then take=Z==1
      elseif m=="BNE" then take=Z==0 elseif m=="BMI" then take=N==1 elseif m=="BPL" then take=N==0
      elseif m=="BVC" then take=V==0 else take=V==1 end
      pc = (pc + 2 + (take and off or 0)) % 65536; cyc = cyc + (take and 3 or 2)
    elseif m == "JMP" then
      local t = rd16(pc+1)
      if mode == "ind" then t = rd(t) + rd(t - t%256 + (t+1)%256)*256 end
      pc = t; cyc = cyc + 3
    elseif m == "JSR" then
      local r = (pc+2) % 65536
      push(rsh(r, 8)); push(r % 256); pc = rd16(pc+1); cyc = cyc + 6
    elseif m == "RTS" then
      local lo = pull(); pc = (lo + pull()*256 + 1) % 65536; cyc = cyc + 6
    elseif mode == "imp" or mode == "acc" then
      if mode == "acc" then A = shift(m, A) else IMP[m]() end
      pc = pc + 1; cyc = cyc + 2
    else
      local a = EA[mode]()
      if m=="STA" then wr(a,A) elseif m=="STX" then wr(a,X) elseif m=="STY" then wr(a,Y)
      elseif m=="INC" then wr(a, nz(rd(a)+1)) elseif m=="DEC" then wr(a, nz(rd(a)-1))
      elseif m=="ASL" or m=="LSR" or m=="ROL" or m=="ROR" then wr(a, shift(m, rd(a)))
      else
        local v = rd(a)
        if m=="LDA" then A=nz(v) elseif m=="LDX" then X=nz(v) elseif m=="LDY" then Y=nz(v)
        elseif m=="AND" then A=nz(band(A,v)) elseif m=="ORA" then A=nz(bor(A,v)) elseif m=="EOR" then A=nz(bxor(A,v))
        elseif m=="ADC" then add(v) elseif m=="SBC" then add(255-v)
        elseif m=="CMP" then cmp(A,v) elseif m=="CPX" then cmp(X,v) elseif m=="CPY" then cmp(Y,v)
        elseif m=="BIT" then Z = band(A,v)==0 and 1 or 0; N = rsh(v,7); V = band(rsh(v,6),1) end
      end
      pc = pc + SIZE[mode]; cyc = cyc + 4
    end
  end
  local out = {}
  for i = 1, #ev do out[i] = ev[i] - (ev[i-1] or ev[1]) end
  return out
end
