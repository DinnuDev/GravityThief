// Chapter 1 — The Falling City. Dialogue scripts.
// Entry forms: { s, t } line · { choice: [{ t, set, then: [...] }] } · { set: {flag: value} } · { add: {flag: n} }
// { if: 'flag', then: [...], else: [...] } · { sfx: 'name' }
export default {
  intro: [
    { s: 'dace', t: 'Orrin. You on channel?' },
    { s: 'cass', t: 'Unfortunately.' },
    { s: 'dace', t: "Smelter Four's crane came off its footings an hour ago. It's drifting. I want it cut loose and cabled before it takes the roof with it." },
    { s: 'cass', t: 'Last shift before my debt review, and you give me the one job that floats.' },
    { s: 'dace', t: 'Last shift before your debt review, I give you the job that pays double. Rail yard, then the gantry. Move.' },
    { s: 'cass', t: 'Moving.' },
  ],
  ledge: [
    { s: 'cass', t: "Loading ledge is three metres. I'm not." },
    { s: 'cass', t: "That crate'll do. Shove it over and climb." },
  ],
  rising: [
    { s: 'cass', t: 'East block is going up. Whole streets, lifting off like ash off a fire.' },
    { s: 'cass', t: "Sixty years the Lightening's been 'slow and natural'. Doesn't look slow from here." },
  ],
  coreCrate: [
    { s: 'cass', t: "Scrap tag. 'Halvard Workshop. Estate of H. Merrow. No value.'" },
    { s: 'cass', t: "No value, and it's humming." },
    { sfx: 'crate-open' },
    { s: 'cass', t: "A lantern with fins, dead as a bolt. And... a bracer. Heavy. Warm." },
    { sfx: 'core-bind' },
    { s: 'cass', t: 'Hey. Hey! Let go of my— it closed on its own.' },
    { s: 'haldis', t: "If you're hearing this, the Core has decided you're the one holding it. Sorry. It was never any good at asking." },
    { s: 'haldis', t: "It reads heft. It can take the weight out of small things and hold it. Don't take more than you can carry." },
    { s: 'haldis', t: "That's more advice than I ever followed." },
    { s: 'cass', t: "A dead woman's voice coming out of my wrist. Fine. Normal shift." },
    { s: 'dace', t: "Orrin, the gantry cabin's lifting off its footings. I'm in it. That's not a request for sympathy. It's a request for speed." },
    { s: 'cass', t: 'On my way. Apparently with company.' },
  ],
  firstExtract: [
    { s: 'cass', t: "It's... floating. I took the weight out of it and it's floating." },
    { s: 'cass', t: 'The Lightening grabs anything with no heft and takes it up. Same as the east block.' },
  ],
  gate: [
    { s: 'cass', t: 'Steel crate, wedged in the gate channel. Too heavy to shift, too tall to climb past.' },
    { s: 'cass', t: 'Core says two stones in it. I can hold three.' },
  ],
  coreFull: [
    { s: 'cass', t: "Core's full. It won't take any more." },
    { s: 'cass', t: 'Ballast stake ahead. The foundry drives those into bedrock to hold the yards down. It should take a charge.' },
  ],
  slab: [
    { s: 'cass', t: 'Walkway is six metres up, and the stairs went with the east block.' },
    { s: 'cass', t: 'Something with no heft rises. Strong enough to carry one person, exactly. That is how the roof crews went last spring.' },
    { s: 'cass', t: "Stand on the slab. Take its weight. Don't think about the roof crews." },
  ],
  witness: [
    { s: 'witness', t: "You're early." },
    { s: 'cass', t: "Who— hey! Get off that girder, it's not cabled!" },
    { s: 'witness', t: "It was never cabled. It won't need to be. Ask me again yesterday." },
    { s: 'cass', t: '...Gone. Lack of sleep. That is all that was.' },
  ],
  echo1: [
    { s: 'haldis', t: 'Note to self: the Core is not a weapon.' },
    { s: 'haldis', t: 'Note to self: stop writing notes to yourself.' },
    { s: 'haldis', t: "Note to self— they're on the stairs. Put it in the scrap. Somebody who needs it will find it." },
    { s: 'cass', t: 'Somebody did.' },
    { set: { echoes_found: '+1' } },
  ],
  kite: [
    { s: 'cass', t: "Pim's kite. The kid's been chasing this thing since the Thaw Market." },
    { s: 'cass', t: "Tangled on a slab two storeys up. Of course it is." },
    { set: { pim_kite: true } },
  ],
  cabinApproach: [
    { s: 'dace', t: "I can see you. There's a post jammed in the door. I've been kicking it for twenty minutes." },
    { s: 'cass', t: 'Three stones of girder. The Core can just about take that, if I empty it first.' },
  ],
  rescue: [
    { s: 'dace', t: 'Took your time.' },
    { s: 'cass', t: "You're welcome." },
    { s: 'dace', t: "What's that on your arm?" },
    { s: 'cass', t: 'Scrap.' },
    { s: 'dace', t: "Scrap doesn't glow, Orrin." },
    { s: 'dace', t: 'The Guild will want it. Anything that comes loose in the yards belongs to the Guild. You know salvage law better than anyone.' },
    { s: 'cass', t: 'I know it better than you, Dace. I paid for it.' },
    { s: 'dace', t: "Eight years. Your brother's line—" },
    { choice: [
      { t: 'It held. The surge broke it.', then: [
        { s: 'cass', t: 'It was rigged to spec. The Drop broke it, not me.' },
        { s: 'dace', t: '...Course it was.' },
        { set: { told_dace_truth: false } },
      ] },
      { t: 'I skipped the redundancy line.', then: [
        { s: 'cass', t: "I skipped the second line. Shift was running late. I've never said that out loud." },
        { s: 'dace', t: '...I signed off on that shift, Cass. I knew we were late.' },
        { s: 'dace', t: "Nobody's line holds through a forty-metre drop. Nobody's." },
        { set: { told_dace_truth: true } },
      ] },
      { t: "Don't.", then: [
        { s: 'cass', t: "Don't." },
        { s: 'dace', t: 'Fine.' },
      ] },
    ] },
    { s: 'dace', t: "Get out of the yards before the Enforcers come up for the crane. I didn't see your wrist." },
    { sfx: 'drone-wake' },
    { s: 'unit', t: 'Bearer.' },
    { s: 'cass', t: '...And now the lantern is talking.' },
    { set: { dace_rescued: true } },
  ],
};
