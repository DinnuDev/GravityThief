// Chapter 2 — The First Theft. Dialogue scripts.
// Speaker 'companion' resolves to Sorrel or Unit depending on the sorrel_named flag.
export default {
  intro: [
    { s: 'unit', t: 'Bearer. Your heart rate is elevated. Is that customary?' },
    { s: 'cass', t: 'It is when lanterns talk to me.' },
    { s: 'unit', t: 'I am a survey unit. My designation is not stored. My instruction is: accompany the bearer of the Core. Assist.' },
    { s: 'cass', t: 'Assist how?' },
    { s: 'unit', t: 'I can read the heft of objects at a distance, and I can hold an opinion. I am told the second is less useful.' },
    { choice: [
      { t: 'You need a name. Sorrel.', then: [
        { set: { sorrel_named: true }, add: { sorrel_trust: 1 } },
        { s: 'sorrel', t: 'Sorrel. That is a plant. You have named me after a plant.' },
        { s: 'cass', t: 'Sour leaf. Grows in the slag where nothing else will. Suits you.' },
        { s: 'sorrel', t: 'I will consider whether that is a compliment.' },
      ] },
      { t: '"Unit" is fine.', then: [
        { set: { sorrel_named: false } },
        { s: 'unit', t: 'Understood.' },
        { s: 'cass', t: "Don't get attached. I'm selling you the second we're out of the yards." },
        { s: 'unit', t: 'Understood. I do not think you mean that.' },
      ] },
    ] },
    { s: 'brack', t: 'Cass Orrin. Enforcer Brack, Halvard Salvage Guild. You are holding loose salvage. Surrender it at the Low Yards gate and your debt review will note your cooperation.' },
    { s: 'cass', t: "Note my cooperation in the debt. It's older than you are." },
    { s: 'companion', t: 'The Low Yards elevator reaches orbit. Something in my memory points up. I do not know why I know that.' },
    { s: 'cass', t: 'Then up it is. Through the Low Yards.' },
    { s: 'cass', t: "...Haven't been down here in eight years." },
  ],
  pim: [
    { s: 'pim', t: 'Cass! You found my kite!' },
    { s: 'cass', t: 'It found a slab. I just took the weight off the slab.' },
    { s: 'pim', t: "Enforcers are all over the main gate. Brack's got the big drones out. Go through the sorting yard. They never check the plates." },
    { s: 'pim', t: 'And the cable on the old slab by the yard gate? Rated three. Everybody knows that. Bet you could break it.' },
    { add: { pim_trust: 1 } },
  ],
  transfer: [
    { s: 'haldis', t: "Second lesson. What you take, you can give. Pour it into something else." },
    { s: 'haldis', t: 'Heavy things fall harder, press harder, and break whatever is holding them up. Be careful what you make heavy.' },
  ],
  pourHint: [
    { s: 'companion', t: 'The sorting plate needs three stones. The crate on it weighs one.' },
    { s: 'cass', t: 'And three little ingots up on a shelf nobody can reach. Nobody needs to reach them.' },
  ],
  pourDone: [
    { s: 'companion', t: 'Three stones on a three-stone plate. A tidy theft.' },
  ],
  lift: [
    { s: 'cass', t: 'Counterweight lift. Two pans on one cable. The heavier one sinks.' },
    { s: 'companion', t: 'If you stand on the far pan, the near pan must outweigh you by three stones to raise you to the ledge.' },
  ],
  drones: [
    { s: 'brack', t: 'Scrap drones are licensed to restrain. Stand still and they will be gentle.' },
    { s: 'cass', t: "They've never been gentle." },
    { s: 'companion', t: 'They hover on thrusters rated for two stones. They weigh one.' },
    { s: 'cass', t: 'So if they weighed three...' },
  ],
  droneDown: [
    { s: 'companion', t: 'It could not carry its own weight. I find that... relatable. Is that the word?' },
    { s: 'cass', t: "That's the word." },
  ],
  tether: [
    { s: 'cass', t: 'Tether post seven.' },
    { s: 'companion', t: 'There is a heft scar on this post. Old. Eight years.' },
    { s: 'cass', t: 'Yeah.' },
    { s: 'cass', t: 'My brother was on this line. Tobin. Sixteen. The yards dropped forty metres for eleven seconds and the line parted.' },
    { s: 'companion', t: 'Did you rig the line?' },
    { s: 'cass', t: 'Read the scar.' },
    { s: 'companion', t: 'The scar says the load exceeded any rated cable by a factor of nine. It does not say who rigged it.' },
    { s: 'companion', t: 'It also says the surge did not start here. It came down from above. From orbit.' },
    { s: 'cass', t: '...Keep reading. One day it might say the rest.' },
    { set: { tether_read: true }, add: { sorrel_trust: 1 } },
  ],
  echo2: [
    { s: 'haldis', t: "Ines, if you find this before they do: I built the thing that emptied Pell. I signed my name to the drawings." },
    { s: 'haldis', t: "The Core is the only way I know to give it back. Not to them. To the worlds." },
    { s: 'haldis', t: "And if it's not you who finds this... whoever you are, I'm sorry. It's heavier than it looks." },
    { s: 'companion', t: 'Ines. I know that name. I do not know how I know it.' },
    { set: { echoes_found: '+1' } },
  ],
  snap: [
    { s: 'companion', t: "The slab's cable is rated for three stones. The slab weighs two." },
    { s: 'cass', t: 'Not for long.' },
  ],
  gateOpen: [
    { s: 'brack', t: "Orrin! That's Guild property you're dropping!" },
    { s: 'cass', t: 'Then come and pick it up.' },
  ],
  ending: [
    { s: 'witness', t: 'You\'re late. You were always late.' },
    { s: 'cass', t: 'You again. Who are you?' },
    { s: 'witness', t: "You're early. From where I stand it is the same thing." },
    { s: 'companion', t: 'Bearer, there is no one on the elevator roof. There is a... gap, where my sensors expect a person.' },
    { s: 'witness', t: 'Tell the lantern that Ines says hello. Tell it she was sorry. Tell it in that order.' },
    { s: 'companion', t: 'Who is Ines?' },
    { s: 'cass', t: 'You tell me.' },
    { s: 'companion', t: 'I do not know. I do not know why I am frightened.' },
    { s: 'cass', t: "Get in. We're going up." },
    { set: { witness_ch2: true } },
  ],
};
