// Stormhaven — content data. Eight hero classes, twelve foe types, nine chapters.
// Every counted thing here is real, reachable in play, and asserted by tools/harness.mjs.

export const HEROES = [
  { id:'kael', name:'Kael', cls:'Stormblade Captain', weapon:'sabre', hair:'#2b2118', skin:'#e8b08a', coat:'#b03a2e', trim:'#f4c95d', cape:'#7c241c',
    hp:34, atk:11, def:3, move:4, range:[1,1], speed:7, blurb:'Captain of the Stormhaven. Fights where the line is thinnest.',
    abilities:[
      {id:'riposte',name:'Tempest Riposte',icon:'⚔',kind:'strike',range:1,power:6,cd:0,desc:'A duelling cut: +6 damage.'},
      {id:'rally',name:'Captain\u2019s Rally',icon:'⚑',kind:'rally',range:0,radius:2,power:3,cd:3,desc:'Allies within 2 gain +3 ATK for 2 turns.'},
      {id:'skyfall',name:'Skyfall Dive',icon:'☄',kind:'blast',range:3,radius:1,power:8,cd:4,desc:'Leap and crash down: 8 damage in a plus.'}]},
  { id:'wren', name:'Wren', cls:'Skyarcher', weapon:'bow', hair:'#d9a441', skin:'#f0c39a', coat:'#2e7d5b', trim:'#f7e3a1', cape:'#1d5240',
    hp:26, atk:10, def:1, move:4, range:[2,3], speed:9, blurb:'Raised in the rigging. Never misses twice.',
    abilities:[
      {id:'pin',name:'Pinning Shot',icon:'➶',kind:'hex',range:3,power:5,status:'slow',cd:2,desc:'5 damage and Slow for 2 turns.'},
      {id:'volley',name:'Arrow Rain',icon:'☂',kind:'blast',range:3,radius:1,power:6,cd:3,desc:'6 damage in a plus, from the clouds.'},
      {id:'guststep',name:'Gust Step',icon:'≋',kind:'blink',range:3,power:0,cd:3,desc:'Ride a gust up to 3 tiles away.'}]},
  { id:'odessa', name:'Odessa', cls:'Tidecaller', weapon:'staff', hair:'#274156', skin:'#c98a5e', coat:'#1f6f8b', trim:'#a8e6e0', cape:'#14495c',
    hp:27, atk:9, def:2, move:3, range:[1,2], speed:6, blurb:'Hears the sky-sea in her sleep. It answers.',
    abilities:[
      {id:'mend',name:'Mending Tide',icon:'✚',kind:'heal',range:3,power:12,cd:0,desc:'Restore 12 HP to an ally.'},
      {id:'surge',name:'Tidal Surge',icon:'≈',kind:'shove',range:2,power:5,cd:2,desc:'5 damage and shove the foe back 2.'},
      {id:'maelstrom',name:'Maelstrom',icon:'◎',kind:'blast',range:3,radius:1,power:9,cd:4,desc:'A whirlpool of sky-water: 9 in a plus.'}]},
  { id:'bram', name:'Bram', cls:'Ironrigger', weapon:'wrench', hair:'#5a4632', skin:'#e0a878', coat:'#8a5a2b', trim:'#ffd166', cape:'#5e3c1a',
    hp:36, atk:9, def:4, move:3, range:[1,1], speed:4, blurb:'Keeps the ship flying. Keeps the crew standing.',
    abilities:[
      {id:'turret',name:'Deploy Sky-Turret',icon:'✦',kind:'summon',range:1,power:0,summon:'turret',cd:4,desc:'A turret that shoots foes at range 3.'},
      {id:'patch',name:'Field Patch',icon:'⚙',kind:'ward',range:2,power:10,cd:2,desc:'Give an ally a 10-point shield.'},
      {id:'overcharge',name:'Overcharge',icon:'⚡',kind:'chain',range:3,power:7,cd:3,desc:'Lightning arcs to up to 3 foes for 7.'}]},
  { id:'sable', name:'Sable', cls:'Nightwing Rogue', weapon:'daggers', hair:'#1c1c28', skin:'#e8c39a', coat:'#3b2d5c', trim:'#c9a7eb', cape:'#241a3d',
    hp:25, atk:12, def:1, move:5, range:[1,1], speed:10, blurb:'Was a Void spy. Chose the sky instead.',
    abilities:[
      {id:'backstab',name:'Backstab',icon:'†',kind:'strike',range:1,power:8,cd:2,desc:'+8 damage from the dark.'},
      {id:'smoke',name:'Smoke Veil',icon:'☁',kind:'ward',range:0,power:8,cd:3,desc:'Shield yourself for 8 and gain +2 move next turn.'},
      {id:'shadowstep',name:'Shadow Step',icon:'☾',kind:'blink',range:4,power:0,cd:3,desc:'Slip through shadow up to 4 tiles.'}]},
  { id:'ilya', name:'Ilya', cls:'Galeweaver', weapon:'orb', hair:'#e8e4da', skin:'#f0c8a8', coat:'#4a6fa5', trim:'#dbeafe', cape:'#2f4a73',
    hp:26, atk:11, def:1, move:3, range:[1,3], speed:8, blurb:'Weaves weather the way others weave cloth.',
    abilities:[
      {id:'frost',name:'Frost Lash',icon:'❄',kind:'hex',range:3,power:6,status:'slow',cd:2,desc:'6 damage and Slow for 2 turns.'},
      {id:'stormcall',name:'Stormcall',icon:'ϟ',kind:'blast',range:3,radius:1,power:10,cd:4,desc:'Call the storm down: 10 in a plus.'},
      {id:'tailwind',name:'Tailwind',icon:'➤',kind:'rally',range:0,radius:2,power:2,cd:3,desc:'Allies within 2 gain +2 ATK for 2 turns.'}]},
  { id:'marta', name:'Marta', cls:'Bulwark Paladin', weapon:'shield', hair:'#8c3b2e', skin:'#d99a6c', coat:'#c8cdd6', trim:'#f4c95d', cape:'#8c1f28',
    hp:40, atk:9, def:5, move:3, range:[1,1], speed:5, blurb:'A wall that walks. The crew shelters behind her.',
    abilities:[
      {id:'shieldbash',name:'Shield Bash',icon:'⛨',kind:'shove',range:1,power:6,cd:2,desc:'6 damage and shove the foe back 1.'},
      {id:'aegis',name:'Aegis of Dawn',icon:'☀',kind:'ward',range:2,power:12,cd:3,desc:'Give an ally a 12-point shield.'},
      {id:'dawnheal',name:'Dawn\u2019s Mercy',icon:'✿',kind:'heal',range:2,power:10,cd:3,desc:'Restore 10 HP to an ally.'}]},
  { id:'fen', name:'Fen', cls:'Beastfriend', weapon:'spear', hair:'#3f5a36', skin:'#c98a5e', coat:'#5b7f3c', trim:'#e9f5c8', cape:'#3a5527',
    hp:30, atk:10, def:2, move:4, range:[1,2], speed:7, blurb:'His wolf Skye has never lost a scent — or a friend.',
    abilities:[
      {id:'callwolf',name:'Call Skye',icon:'♞',kind:'summon',range:1,power:0,summon:'wolf',cd:4,desc:'Skye the sky-wolf joins the fight.'},
      {id:'snare',name:'Thorn Snare',icon:'✿',kind:'hex',range:2,power:4,status:'root',cd:3,desc:'4 damage and Root: the foe cannot move.'},
      {id:'packhowl',name:'Pack Howl',icon:'♪',kind:'rally',range:0,radius:3,power:2,cd:4,desc:'Allies within 3 gain +2 ATK for 2 turns.'}]},
];

export const SUMMONS = {
  wolf:   { id:'wolf',   name:'Skye',        cls:'Sky-Wolf',  hp:20, atk:9,  def:2, move:5, range:[1,1], speed:9, coat:'#7a8699', trim:'#e8eef7' },
  turret: { id:'turret', name:'Sky-Turret',  cls:'Turret',    hp:18, atk:8,  def:3, move:0, range:[1,3], speed:3, coat:'#8a5a2b', trim:'#ffd166' },
};

// Twelve foe types of the Void Armada. `special` drives the AI: slam = telegraphed
// area attack (bosses), summon, mend, poison, charge, volley.
export const FOES = {
  husk:      { name:'Void Husk',      hp:20, atk:8,  def:1, move:3, range:[1,1], speed:4, coat:'#4a4458', trim:'#9d8fc2', kind:'husk' },
  stinger:   { name:'Harpy Stinger',  hp:17, atk:9,  def:0, move:5, range:[1,1], speed:9, coat:'#7a3b5e', trim:'#f2a7c3', kind:'harpy', flying:true },
  cannoneer: { name:'Deck Cannoneer', hp:19, atk:10, def:1, move:2, range:[2,3], speed:3, coat:'#5c4a32', trim:'#ffb347', kind:'cannon' },
  acolyte:   { name:'Null Acolyte',   hp:18, atk:8,  def:1, move:3, range:[1,2], speed:5, coat:'#2e2a4a', trim:'#b8a9e8', kind:'acolyte', special:'mend' },
  brute:     { name:'Hull Brute',     hp:38, atk:12, def:3, move:3, range:[1,1], speed:3, coat:'#5e3a2e', trim:'#e88a5e', kind:'brute', big:true },
  wraith:    { name:'Gale Wraith',    hp:16, atk:10, def:0, move:4, range:[1,2], speed:8, coat:'#7fb3c8', trim:'#e6f7ff', kind:'wraith', flying:true },
  sapper:    { name:'Ember Sapper',   hp:18, atk:9,  def:1, move:4, range:[1,2], speed:6, coat:'#7a2e1f', trim:'#ffb347', kind:'sapper', special:'poison' },
  lancer:    { name:'Void Lancer',    hp:24, atk:11, def:2, move:4, range:[1,1], speed:6, coat:'#333a52', trim:'#c9d6f2', kind:'lancer', special:'charge' },
  brood:     { name:'Broodmother',    hp:30, atk:8,  def:2, move:2, range:[1,2], speed:4, coat:'#3d5a3a', trim:'#b7e39a', kind:'brood', special:'summon' },
  morvane:   { name:'Captain Morvane',hp:64, atk:13, def:3, move:3, range:[1,2], speed:6, coat:'#6e1423', trim:'#f4c95d', kind:'boss', boss:true, special:'slam' },
  vesskar:   { name:'Vesskar, Sky Leviathan', hp:96, atk:15, def:4, move:2, range:[1,2], speed:5, coat:'#1f4a5c', trim:'#8fe3d4', kind:'leviathan', boss:true, big:true, special:'slam' },
  nulladm:   { name:'Admiral Null',   hp:110,atk:16, def:4, move:3, range:[1,3], speed:7, coat:'#191926', trim:'#e8e4ff', kind:'boss', boss:true, special:'slam' },
};

// Ten terrain rules. cost = movement points to enter; def = damage shaved off;
// atk = bonus damage dealt from the tile; evade = % chance attacks miss.
export const TERRAIN = {
  '.': { name:'Meadow',        cost:1, def:0, atk:0, evade:0 },
  'T': { name:'Pinewood',      cost:2, def:2, atk:0, evade:15 },
  '^': { name:'Cliff Perch',   cost:2, def:1, atk:2, evade:0 },
  'c': { name:'Cloudbank',     cost:1, def:0, atk:0, evade:25 },
  '*': { name:'Crystal Field', cost:1, def:0, atk:3, evade:0 },
  '#': { name:'Ruined Wall',   cost:99,def:0, atk:0, evade:0, blocks:true },
  '=': { name:'Sky Bridge',    cost:1, def:0, atk:0, evade:0 },
  'v': { name:'Ember Vent',    cost:1, def:0, atk:0, evade:0, hazard:4 },
  '+': { name:'Lantern Shrine',cost:1, def:1, atk:0, evade:0, heal:5 },
  '~': { name:'Void Rift',     cost:99,def:0, atk:0, evade:0, blocks:true },
};

// Nine chapters. Maps are 10x7 authored layouts; H = hero deployment, letters in
// `foes` are placed in reading order. Objective: rout | boss | reach | survive.
export const CHAPTERS = [
  { title:'The Shattered Dock', sky:'dawn', objective:'rout', par:6, gold:60,
    story:'The Void Armada burns the mooring docks at dawn. Cut the raiders off before the fleet sails.',
    map:['..T....T..','....^^....','.T..==..T.','....==..v.','..c....c..','.T..##..T.','....HH....'],
    foes:['husk','husk','stinger','sapper','husk'] },
  { title:'Pines Above the Sea', sky:'noon', objective:'rout', par:7, gold:70,
    story:'Harpy nests choke the pine isles. Clear the canopy road for the refugee skiffs.',
    map:['T.T....T.T','..T.^^.T..','.T......T.','...c##c...','.T......T.','..T.++.T..','T...HH...T'],
    foes:['stinger','stinger','husk','acolyte','stinger','lancer'] },
  { title:'Captain Morvane', sky:'dusk', objective:'boss', par:8, gold:110,
    story:'Morvane, who sold the sky-roads to the Void, waits on the burning pier. End his bargain.',
    map:['....##....','.v......v.','..T.^^.T..','....==....','.c......c.','..T.++.T..','....HH....'],
    foes:['husk','cannoneer','morvane','cannoneer','lancer','husk'] },
  { title:'The Crystal Reefs', sky:'aurora', objective:'reach', par:7, gold:90,
    story:'Light the far beacon before the Armada charts the reef. One hero on the lantern wins it.',
    map:['*..T..T..*','.c..##..c.','..*....*..','T...vv...T','..c....c..','.T..##..T.','....HH....'],
    foes:['wraith','husk','sapper','wraith','brute','acolyte'], beacon:[9,0] },
  { title:'Hold the Causeway', sky:'storm', objective:'survive', par:6, gold:100, turns:5,
    story:'Hold the sky-bridge for five turns while the Stormhaven takes on the wounded.',
    map:['~~..==..~~','~~.T==T.~~','....==....','.c..==..c.','....==....','..T.==.T..','....HH....'],
    foes:['lancer','husk','lancer','cannoneer','brute','stinger'] },
  { title:'Vesskar Wakes', sky:'storm', objective:'boss', par:9, gold:140,
    story:'The Armada chained a sky leviathan. Break the chain — or the beast. Watch its shadow.',
    map:['..c....c..','.T..^^..T.','....~~....','v...==...v','....~~....','.T..++.T..','....HH....'],
    foes:['acolyte','wraith','vesskar','wraith','sapper','husk'] },
  { title:'The Drowned Choir', sky:'dusk', objective:'rout', par:8, gold:120,
    story:'Null acolytes sing the isles down into the sea. Silence the choir loft by loft.',
    map:['.T..##..T.','....^^....','c..*..*..c','....==....','..v....v..','.T..++.T..','....HH....'],
    foes:['acolyte','brood','acolyte','wraith','brute','lancer','sapper'] },
  { title:'Emberfall Anchorage', sky:'ember', objective:'reach', par:8, gold:130,
    story:'Race the fire to the far lantern. The vents breathe, the Armada watches.',
    map:['v..T..T..v','..c.##.c..','.v......v.','...*^^*...','.v......v.','..T.++.T..','....HH....'],
    foes:['sapper','cannoneer','brute','stinger','lancer','wraith','husk'], beacon:[0,0] },
  { title:'Admiral Null', sky:'void', objective:'boss', par:10, gold:200,
    story:'Above the last isle, Admiral Null unmakes the sky itself. Bring the dawn back.',
    map:['*..~~~~..*','.c..##..c.','..T.^^.T..','....==....','.v......v.','..T.++.T..','....HH....'],
    foes:['lancer','acolyte','nulladm','brood','wraith','brute','cannoneer'] },
];

export const BOONS = [
  { id:'whet',  name:'Stormglass Edge', icon:'⚔', desc:'All heroes +2 ATK, forever.' },
  { id:'heart', name:'Heart of the Fleet', icon:'♥', desc:'All heroes +6 max HP and heal 6.' },
  { id:'boots', name:'Gale Boots', icon:'≋', desc:'All heroes +1 move.' },
  { id:'aegis', name:'Aegis Plating', icon:'⛨', desc:'All heroes +1 DEF.' },
  { id:'tonic', name:'Captain\u2019s Tonic', icon:'✚', desc:'Gain 3 potions and 60 gold.' },
  { id:'lens',  name:'Farseeing Lens', icon:'◎', desc:'Ranged heroes +1 max range.' },
  { id:'swift', name:'Swift Rigging', icon:'➤', desc:'All abilities cool down 1 turn faster.' },
  { id:'ward',  name:'Warding Charms', icon:'☾', desc:'Heroes start each battle with an 8 shield.' },
  { id:'luck',  name:'Lucky Doubloon', icon:'★', desc:'+50% gold from every chapter.' },
];

export const SKIES = {
  dawn:  { top:'#2e4a7a', mid:'#e8875a', low:'#f7c873', sun:'#ffe9b0', cloud:'rgba(255,214,178,.85)', far:'#5a6fa8' },
  noon:  { top:'#2f7fc4', mid:'#7ec8e8', low:'#dff4fb', sun:'#fff6d8', cloud:'rgba(255,255,255,.92)', far:'#6fa8c8' },
  dusk:  { top:'#35255e', mid:'#b04a6e', low:'#f2a65a', sun:'#ffd9a0', cloud:'rgba(244,180,160,.8)', far:'#5e4a7a' },
  aurora:{ top:'#12283e', mid:'#1f6f6a', low:'#8fe3c0', sun:'#d8ffe9', cloud:'rgba(190,240,220,.75)', far:'#2a5a6e' },
  storm: { top:'#2a3448', mid:'#54677f', low:'#9db4c6', sun:'#e8eef4', cloud:'rgba(200,212,224,.85)', far:'#43536b' },
  ember: { top:'#3a1e2e', mid:'#a63d2a', low:'#f28c4a', sun:'#ffc98a', cloud:'rgba(240,170,130,.8)', far:'#6e3a3a' },
  void:  { top:'#0d0d22', mid:'#2e2352', low:'#6e4a8a', sun:'#e8e4ff', cloud:'rgba(170,150,220,.7)', far:'#3a2e5e' },
};
