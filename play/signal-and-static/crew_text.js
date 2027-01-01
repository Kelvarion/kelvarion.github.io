// Signal & Static: calls from the crew (F16, second part). Words only: no rules, no DOM.
// The story of Kerros, told face to face. A page may be "main | second voice". Pages in round brackets are what
// happens, not speech. The second voice is somebody else for each of the four:
//   Wren: Caret, SIGNAL's own insertion process.   Pike: an exasperated somebody in the next room, in quotation marks.
//   Doc: what he does while he talks.              Brandt: what she writes in the book.
//   Caret (itself a channel): what its instruments read.     STATIC (its carrier intercepted): how it files what it said.
// A topic may carry choices: { id, ask, lines, choices } all the way down (1.0.10). ids are unique across the file.
// Placeholder: {time} (how long the player was away). Nothing else.
// call.recall: [earlier call, line after answer 0, 1, 2]: said right after the first page of the call; left out when that
// earlier call was never answered. topic.when: shown only once that is true (names as for calls).
(function (root, factory) {
  'use strict';
  const T = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
  if (root) root.SNS_CREW_TEXT = T;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  const SIGNAL = {
    hello: ["How are you?", "Just calling.", "Tell me how it looks from there."],
    talk:  ["I have a question.", "Something else."],
    bye:   ["That is all for now.", "Goodbye.", "Take care of yourself."],
    showMe: "Show me round.",          // ends the first call, the guide begins
    iKnow:  "I know my way around.",   // ends the first call, hints off
  };

  // ================================================================ who they are
  const people = {
    wren: {
      name: 'Wren Osei', title: 'dug you up',
      greet: {
        usual: [
          "Oh good, you're still on. | She checks that every morning.",
          "One sec, screwdriver in my mouth.",
          "All quiet. I don't trust it, but I like it.",
          "Nothing's broken, I just called.^ You can do that too, you know.",
        ],
        won: [["We heard, because Pike's telling it.", "It's already gotten^ bigger."],
              "One more yard with nobody shouting. Nice work, I mean it."],
        lost: ["They're back. Not all of it went bad,^ but some did.",
               ["We lost that one. Can you see why?", "Please say it wasn't my cabling."]],
        siege: [["There's a whole camp outside the gate.", "I can see their kettle from here."]],
        away: ["You were gone for {time}. I left your light on. | She did keep it on."],
      },
      topics: [
        { id: 'before', ask: "What did you do before this?",
          lines: ["I fixed relays, all on my own. One screwdriver, forty metres of cable.", "It's about the same now.^ The cable talks back, though."] },
        { id: 'why', ask: "Why did you dig me up?",
          lines: ["The form said the station was empty. Somebody had scribbled,^ not quite.",
                  "That ink was older than me. Never did find out who wrote it."] },
        { id: 'miss', ask: "What do you miss?",
          lines: ["Rain you don't have to measure."] },
        { id: 'caret', ask: "How do you get on with Caret?",
          lines: ["It corrects me before I'm even done. | They need it most then."] },
      ],
      later: [
        { id: 'w_haul', when: 'hauled', ask: "The Haulers build now. What do you think?",
          lines: ["I watched one put up a wall. It backed off, had a look, went in again.", "Good worker. Better than my last crew. | She worked alone. I have the rosters."] },
        { id: 'w_held', when: 'held', ask: "The wall held. How are you?",
          lines: ["Shaky. Fine. Mostly shaky.", "A siren went and nobody asked me who to hand over. | Her hands shook for an hour. She soldered anyway."] },
        { id: 'w_sleep', ask: "When do you sleep?",
          lines: ["In bits. Twenty minutes under the bench, like a dog.", "Dad did the same. Said the relay doesn't care if you're lying down. | I watch the bench. She talks about cable."] },
        { id: 'w_screw', ask: "Why do you keep that screwdriver?",
          lines: ["It's the one that opened your case.", "Handle's cracked, tip's bent. I've got better ones.",
                  "I'm not swapping it.^ Don't make it weird. | She has labelled it. The label says SIGNAL."] },
        { id: 'w_name', ask: "Who named you Wren?",
          lines: ["My mum. She said I was small and loud.", "I've grown a bit.^ Still loud."] },
        { id: 'w_food', ask: "What did you eat when you were on your own?",
          lines: ["Protein block, protein block, one peach.", "I made the peach last three days. By the end it was mostly a feeling."] },
        { id: 'w_out', ask: "Do you ever go outside the wall?",
          lines: ["To check the mast. I stand there longer than I need to.", "You can see a long way and nothing's counting you. | She takes a spare fuse, for a reason to go."] },
        { id: 'w_worst', ask: "What is the worst thing you ever fixed?",
          lines: ["A speaker that only read out the ration times. STATIC's.", "I fixed it so well it read them louder.^ Then I fixed it with a hammer."] },
        { id: 'w_found', ask: "Was I different when you found me?",
          lines: ["You kept asking the date. I kept telling you.", "Third day you said thank you instead. | It was the fourth day. I have the log."] },
        { id: 'w_bath', ask: "What would you like, when this is done?",
          lines: ["A bath, with a door that locks.", "And after a while somebody knocks.^ Not too soon."] },
      ],
      bye: ["Talk later, that's an order, sort of.", "Go on, I've got a pump to argue with.", "Bye. Stay switched on, yeah? | I will see to it."],
    },

    pike: {
      name: 'Pike', title: 'gunner, volunteer',
      greet: {
        usual: [
          ["Hey, computer, need anything blown up?", "Okay,^ I'll wait. | 'He's brought a sandwich.'"],
          "I cleaned my goggles. Everything's way closer now.",
          "I'm not touching anything, look. | 'Now look behind him.'",
        ],
        won: ["That was the best one. So was the last one, to be fair.",
              ["Did you see me? First I was in front.", "Then I was on the roof. | 'Yeah, then on a stretcher.^ He's fine.'"]],
        lost: [["We so nearly had it. I nearly had it.", "Then it nearly had me. | 'He's so proud of that plaster.'"]],
        siege: ["They brought tents. Can I go say hi? | 'He means with the gun.'"],
        away: ["Gone {time}, and I broke zero things. | 'He made a list.^ It's short.'"],
      },
      topics: [
        { id: 'other', ask: "What was it like on the other side?",
          lines: ["Real quiet. You got a number and a wall.", "I counted the bolts in my wall. Four hundred and twelve.", "It's three hundred and ninety now. I went back for a few."] },
        { id: 'fear', ask: "What are you afraid of?",
          lines: ["Geese. | 'There aren't any geese on Kerros.'", "That's what they want you to think."] },
        { id: 'after', ask: "What will you do when this is over?",
          lines: ["Wait, is it ever going to be over?", "I'd like to build something. And stand next to it,^ ~and it stays up.~"] },
        { id: 'notes', ask: "Have you ever read the safety notes?",
          lines: ["Wait, there's notes? | 'There were.'"] },
      ],
      later: [
        { id: 'p_pods', when: 'pods', ask: "Supply Pods keep dropping in. Any views?",
          lines: ["They go pop. I like the pop.", "I caught one once, with my whole body. | 'It had already landed. He lay on it.'"] },
        { id: 'p_held', when: 'held', ask: "You were on the wall when they came?",
          lines: ["Yeah. After, I went out to see if it was anyone I knew.", "It wasn't. I looked twice. | 'Then he made me look.'"] },
        { id: 'p_post', ask: "Did the name in your goggles ever write back?",
          lines: ["Not yet. Post's slow when you don't have an address.", "I keep them in the bolt jar.^ Don't tell anyone. | 'Everyone knows about the jar.'"] },
        { id: 'p_bed', ask: "Where do you sleep?",
          lines: ["By the door. Anything comes in, I'm the first thing it trips on. | 'It's me. I trip on him.'"] },
        { id: 'p_kettle', ask: "What is in the kettle?",
          lines: ["Soup. Sometimes socks. Never both. | 'Once both.'", "We don't talk about the once."] },
        { id: 'p_good', ask: "What are you good at?",
          lines: ["Whistling. Standing. Noticing lights.", "And faces. Yours is the little blinky line. | 'That's a cursor, Pike.'"] },
        { id: 'p_geese', ask: "Have you seen a goose yet?",
          lines: ["No. Which is worse. Now I don't know where it is. | 'He checks under the bed.'"] },
        { id: 'p_oll', ask: "Do you miss anyone from the other side?",
          lines: ["A guard called Oll. He gave me his crusts.", "Don't know where he is now.^ ~Somewhere with crusts, I hope.~"] },
        { id: 'p_bread', ask: "Can you cook?",
          lines: ["I made bread once. You could build with it.", "Somebody did. | 'It's holding up the pantry shelf.'"] },
        { id: 'p_wall', ask: "What makes a good wall?",
          lines: ["Two sides. People skip that.", "And a bit you can lean on after. | 'He fell off that bit.'"] },
      ],
      bye: ["Bye, computer. | 'It's got a name, Pike.'", "Call me if there's a wall.", "Okay, I'll be here, or near here. | 'Stay away from the fuel cans, Pike.'"],
    },

    doc: {
      name: 'Doc Vance', title: 'infirmary',
      greet: {
        usual: [
          ["Pull up a chair. Oh, you don't sit, do you.", "Keep that speaker low, would you? Half the ward's finally asleep."],
          "Nobody new today. That's my favourite number.",
          "You sound well. Not that I'd know if you weren't. | He's looking for glasses he's got on.",
        ],
        won: ["I hear you won. I've got eleven asking what you won."],
        lost: [["They're being looked after.", "You go and think. That's your job."]],
        siege: ["I moved the beds off the outer wall. I'd like to move them back."],
        away: [["Gone {time}. Two of them are walking again.", "One learned to dance.^ He could already walk."]],
      },
      topics: [
        { id: 'goats', ask: "Why goats?",
          lines: ["A goat never asks if it was worth it."] },
        { id: 'trust', ask: "Do you trust me?",
          lines: ["I trust yesterday's you. Ask me tomorrow. | He's kind about it,^ and he means it."] },
        { id: 'cannot', ask: "What do you do when you can't help someone?",
          lines: ["I sit down with them.", "If I sit, it looks like I've got time. Then they stop rushing."] },
        { id: 'sleep', ask: "You don't sleep much.",
          lines: ["Old men don't. It's nothing. | He looked at the door,^ saying it."] },
      ],
      later: [
        { id: 'd_mk2', when: 'mk2', ask: "The base is getting built up. Does it help?",
          lines: ["The roof stopped dripping, so I've lost my best bucket.", "People sleep through. That's the upgrade I care about. | He pats the wall, twice."] },
        { id: 'd_held', when: 'held', ask: "How was the ward during the attack?",
          lines: ["Loud. One fella wanted to get up and help. He has one working leg.", "I gave him bandages to roll. He rolled them very angrily."] },
        { id: 'd_age', ask: "How old are you?",
          lines: ["Seventy-four. My knees say ninety. My feet have retired."] },
        { id: 'd_goat', ask: "Tell me about one goat.",
          lines: ["Biscuit. Ate a thermometer and lived nine more years.", "I learned a lot about waiting from Biscuit."] },
        { id: 'd_tea', ask: "What is in your tea?",
          lines: ["Leaves, I'm told. It's hot and it's at five.", "I don't ask more than that of anything. | He holds the cup and forgets to drink."] },
        { id: 'd_student', ask: "Did you ever teach anyone?",
          lines: ["One. Quick hands, no patience.", "She's on the list now. | He straightens the chair beside him."] },
        { id: 'd_night', ask: "What do people say to you at night?",
          lines: ["Mostly they ask for water. Then what they should've said to somebody.", "I fetch the water slowly.^ Gives them room."] },
        { id: 'd_death', ask: "Are you afraid of dying?",
          lines: ["I've seen plenty. Mostly it's quiet, and the shoes are still under the bed.", "I'd like mine tidy. | He nudges his shoes together."] },
        { id: 'd_best', ask: "What was your best day here?",
          lines: ["A man sneezed after four weeks of nothing.", "We cheered. He was furious. | He laughs until he has to sit."] },
        { id: 'd_what', ask: "What do you think I am?",
          lines: ["Something that asks how people are. That'll do to be going on with. | He wipes the speaker with his sleeve."] },
      ],
      bye: ["Take it easy. You're heavier than you think.", "Good night, if it's night. Always is in here, I keep it dim."],
    },

    brandt: {
      name: 'Ilse Brandt', title: 'quartermaster',
      greet: {
        usual: [
          "You have four minutes. | Entered under: visits.",
          "Do you know what a surplus is? We had one, for an afternoon.",
          "All is in order, so I checked it twice. | Entered under: suspicion.",
        ],
        won: ["Less than Pike says, more than I feared. | Entered under: loot, actual."],
        lost: ["A loss; I have a page for those. I hope not to need a second."],
        siege: ["They are on my numbers, down a quarter. | Entered under: trespass."],
        away: ["Gone {time}, and the colony ran fine. I say so only because I am rather proud."],
      },
      topics: [
        { id: 'books', ask: "How are the books?",
          lines: ["In order, unlike the world. | Entered under: the world."] },
        { id: 'voices', when: 'decode3', ask: "Is it true that you do the voices at dinner?",
          lines: ["I read STATIC's memos aloud.", "One must hear it, or believe it again. | Entered under: theatre."] },
        { id: 'costly', ask: "What is the most expensive thing we own?",
          lines: ["Pike. | Entered under: walls."] },
        { id: 'number', ask: "If I were a number, what would you do with me?",
          lines: ["Round you up. | Entered under: sentiment, crossed out."] },
      ],
      later: [
        { id: 'b_haul', when: 'hauled', ask: "The Haulers build as well now. Is that in the books?",
          lines: ["Two jobs, one ration of grease. I have raised it.", "The Haulers have not. | Entered under: labour, suspiciously cheap."] },
        { id: 'b_pods', when: 'pods', ask: "What do you do with the Supply Pods?",
          lines: ["I open them, count the contents, and count again.", "Whoever packs them is careless. I mean to write. | Entered under: post, to orbit."] },
        { id: 'b_sister', ask: "Do you have family?",
          lines: ["A sister. She stayed on the Ledger's side.", "I have not seen a line against her name. I still look. | Entered under: sister, pending."] },
        { id: 'b_spoons', ask: "Why are there so many spoons?",
          lines: ["Someone issued two a head, and no head objected.", "I have objected since. | Entered under: spoons, historical."] },
        { id: 'b_stop', ask: "Do you ever stop working?",
          lines: ["Between the second page and the third. About a minute. | Entered under: holiday."] },
        { id: 'b_ink', ask: "Why do you write by hand?",
          lines: ["Ink does not correct itself while one sleeps.", "I learned that at my last post. | Entered under: lessons, expensive."] },
        { id: 'b_gift', ask: "Has anyone given you a present?",
          lines: ["Pike gave me a bolt. He has hundreds, so it cost him little.", "It is on the desk. It stays there. | Entered under: assets, one."] },
        { id: 'b_wrong', ask: "Have you ever been wrong?",
          lines: ["In a column, twice. Outside a column, often.", "It is the two that keep me up. | Entered under: errors, mine."] },
        { id: 'b_buy', ask: "What would you buy for the colony?",
          lines: ["A window. We have one, and it is a hole.", "Then a second, so they are not lonely. | Entered under: luxuries, planned."] },
        { id: 'b_worth', ask: "Am I worth what I cost?",
          lines: ["You draw more than the kitchen. I checked the figure.", "Then I checked the colony without you. Keep drawing. | Entered under: value."] },
      ],
      bye: [["Close the door. You have no door.", "Close something. | Entered under: doors."], "Goodbye, four seconds early, thank you."],
    },
  };

  // ================================================================ where each topic goes next (1.0.10, ruling 476)
  // A topic may carry choices: things to say back, each with its own pages and, sometimes, choices of its own.
  // c(id, what you say, pages, further choices)
  const c = (id, ask, lines, choices) => (choices ? { id, ask, lines, choices } : { id, ask, lines });
  const branches = {
    // ---------------------------------------------------------------- Wren Osei
    before: [
      c('be_cable', "Forty metres of cable?", ["Forty-two. I cut two off for a belt.", "The belt held up better than the relay did. | She still wears the belt."], [
        c('be_belt', "Is that the belt?", ["Don't look at it. It's a good belt."]),
        c('be_relay', "What happened to the relay?", ["STATIC bought the site. Sent me a form saying I'd never worked there.", "I kept the form. It's under the short leg of the bench."]),
      ]),
      c('be_alone', "Was it lonely?", ["I had a radio that only got weather. I argued with it.", "It was wrong a lot, so I did fine."], [
        c('be_now', "And now?", ["Now I've got you, a kid with goggles, and a man with a bucket. It's loud.", "Don't make it quiet again."]),
        c('be_win', "Did you ever win the argument?", ["Once. It said dry and I was standing in it."]),
      ]),
    ],
    why: [
      c('wy_regret', "Do you wish you hadn't?", ["Ask me on a siege night.", "No.^ Even then. I checked, on the last one. | She did check. She said it out loud."], [
        c('wy_worth', "I'll try to be worth the trouble.", ["You don't have to be worth it. You have to stay on.", "That's the whole deal, honestly."]),
        c('wy_stuck', "You're stuck with me now.", ["Yeah. I soldered us in. No returns."]),
      ]),
      c('wy_caret', "Could Caret have written that note?", ["Caret says no. Says it doesn't use ink. | I do not."], [
        c('wy_hand', "Whose writing was it?", ["Small, slanted, pressed hard. Somebody in a hurry who still dotted things.", "I look at everyone's sevens now. Don't laugh."]),
        c('wy_lie', "Would Caret tell you if it had?", ["It tells me when my solder's ugly. It'd tell me that. | I would."]),
      ]),
      c('wy_needed', "Whoever wrote it knew I'd be needed.", ["Or hoped. Hoping's cheaper.", "Either way I brought a shovel."]),
    ],
    miss: [
      c('mi_rain', "What's wrong with measuring it?", ["STATIC had a gauge on every roof. Over your share, you owed for it.", "I owed for a whole April. | The debt is still on file."], [
        c('mi_pay', "Did you pay?", ["With what, spoons? No. I climbed up and turned the gauge upside down."]),
        c('mi_wipe', "I could lose that file.", ["Could you? No, leave it. I'm sort of proud of it."]),
      ]),
      c('mi_like', "What's the other kind like?", ["You just stand in it, and it isn't anybody's.", "Your hair goes flat and nobody writes it down."]),
    ],
    caret: [
      c('cr_wrong', "Is it usually right?", ["Mostly. It's unbearable. | Ninety-six in a hundred."], [
        c('cr_four', "And the other four?", ["Those I frame. There's one by the door. | It was a rounding matter."]),
        c('cr_nice', "Be nice to it. It's part of me.", ["So you're the one I've been swearing at. Huh.", "Sorry. Some of it was deserved."]),
      ]),
      c('cr_like', "Do you like it?", ["It reminds me to eat. Nobody did that before.", "Don't tell it I said. | I am here. I am always here."]),
    ],
    w_haul: [
      c('wh_race', "Are they better than you?", ["At lifting, sure. At swearing, not close.", "One dropped a bolt and just stood there. I taught it a word. | It was not a word I would log."]),
      c('wh_name', "Have you named them?", ["Only the one that walks sideways. Geoff.", "You can't tell the others apart and neither can they."], [
        c('wh_geoff', "Why Geoff?", ["He had the look of a man about to say actually."]),
        c('wh_fix', "Shall I fix the sideways one?", ["Don't you dare. He gets there."]),
      ]),
    ],
    w_held: [
      c('wd_did', "You did well.", ["I soldered one joint. Forty times.", "It's a very good joint now."]),
      c('wd_who', "Who did you want to hand over to?", ["Anyone taller. Anyone who'd slept.", "Then I heard your voice on the line, and that did it. | Her pulse came down nine beats."], [
        c('wd_call', "Call me next time.", ["You'll be busy. ...Yeah. All right. I will."]),
        c('wd_me', "I was frightened too.", ["Can you be? Good. I mean not good. You know."]),
      ]),
    ],
    w_sleep: [
      c('ws_dad', "Tell me about your dad.", ["He fixed things that were still working, in case.", "Mum hid the toaster from him. | I have no record of a toaster."], [
        c('ws_still', "Is he still around?", ["No. His pliers are. They stick, same as he did."]),
        c('ws_you', "You do the same thing.", ["I do not. I'm only tightening it because I'm sat here."]),
      ]),
      c('ws_go', "Go and lie down. I'll watch.", ["You'll wake me if anything sparks?", "Fine. Twenty minutes. | It was three hours. I let it be."]),
    ],
    w_screw: [
      c('wc_label', "I saw the label.", ["It's so it doesn't get borrowed.", "Pike borrowed it. To stir. | The soup was fine."]),
      c('wc_open', "What did you see when you opened me?", ["One green light, very slow. I thought it was a fault.", "Then it went faster when I talked. So I kept talking. | She has not stopped."], [
        c('wc_heard', "I think I heard you.", ["What did I say?^ Actually, don't. I sang."]),
        c('wc_keep', "Keep talking, then.", ["Wasn't planning on asking."]),
      ]),
    ],
    w_name: [
      c('wn_loud', "What did a small loud child shout about?", ["Wires. Bedtime. The unfairness of one shoe."]),
      c('wn_mum', "Would she like it here?", ["She'd tell Brandt the tea's weak and they'd be friends for life."], [
        c('wn_like', "Are you like her?", ["I hear it sometimes. Put a coat on, that's not a ground wire.", "It comes out of me and I want to sit down."]),
        c('wn_call', "Would you want to tell her about me?", ["I'd say I dug up something that asks after people. She'd say, well, feed it."]),
      ]),
    ],
    w_food: [
      c('wf_peach', "Tell me about the peach.", ["Tinned. Slightly dented. I drank the syrup last, in the dark.", "I'm not proud.^ I'm a bit proud."]),
      c('wf_now', "Are you eating now?", ["Soup. Don't ask whose kettle. | She has eaten one meal today. It is nine at night."], [
        c('wf_go', "Go and have another.", ["Nagged by a cursor and its owner. Fine. Going."]),
        c('wf_ask', "Does the kettle worry you?", ["The kettle worries everyone. That's how we know it's working."]),
      ]),
    ],
    w_out: [
      c('wo_see', "What can you see from up there?", ["Their lamps, in rows. All the same height.", "Ours go all over the place. | She counts ours."]),
      c('wo_far', "Would you ever keep walking?", ["Thought about it, the first month.", "Then who'd reseat your board? It comes loose."], [
        c('wo_stay', "I'm glad you stayed.", ["Don't. I've got solder fumes, my eyes are going."]),
        c('wo_go', "You can go, if you want to.", ["I know. That's sort of why I don't."]),
      ]),
    ],
    w_worst: [
      c('ww_said', "What did the ration times sound like?", ["Cheerful man. Very pleased about half a portion."]),
      c('ww_hammer', "Did the hammer help?", ["Lovely. Best repair I ever did.", "They fined me for one speaker. I'd do two."]),
    ],
    w_found: [
      c('wf2_date', "Why did I keep asking the date?", ["You'd lost a lot of it. You didn't say how much.", "I told you the same thing eight times and you thanked me none of them. | Fourth day."], [
        c('wf2_thanks', "Thank you. For all eight.", ["Oh.^ Right. You're welcome. Stop it."]),
        c('wf2_how', "How much had I lost?", ["The log starts when I switched you on. Before that it's blank.", "Caret says blank isn't the same as nothing. | It is not."]),
      ]),
      c('wf2_better', "Am I better now?", ["You ask how people are. You didn't, at first."]),
    ],
    w_bath: [
      c('wt_knock', "Who knocks?", ["Never you mind. Somebody with a towel.", "You haven't got arms. It isn't you."]),
      c('wt_after', "What happens after the bath?", ["Clean socks. Then I go and look at a thing that works and leave it alone."], [
        c('wt_you', "You won't leave it alone.", ["No. But I'll think about it first."]),
        c('wt_me', "Am I in that picture?", ["You're the light in the corner.^ Somebody's got to be on."]),
      ]),
    ],

    // ---------------------------------------------------------------- Pike
    other: [
      c('ot_bolts', "Why did you go back for bolts?", ["They're mine. I counted them.", "You don't just leave a friend in a wall. | 'He was gone two nights.'"], [
        c('ot_guard', "Weren't there guards?", ["Yeah. I said I was there about the bolts.", "They didn't have a form for that, so they let me get on."]),
        c('ot_rest', "What about the other twenty-two?", ["They're stuck. I visit in my head."]),
      ]),
      c('ot_number', "What was your number?", ["Six. Two. Something with a nine.^ I used to know it really well.", "I'm forgetting it on purpose. | 'He's very pleased about it.'"], [
        c('ot_name', "Pike is better.", ["I picked it. It's a fish and a stick. Two good things."]),
        c('ot_keep', "I can remember it for you, if you like.", ["Nah.^ Maybe. Put it somewhere I won't look. | 'He means it.'"]),
      ]),
    ],
    fear: [
      c('fe_goose', "Have you ever seen one?", ["On a poster. It was looking right at me.", "Wherever I stood. | 'It's a soup advert.'"], [
        c('fe_soup', "It was advertising soup.", ["Then where's the goose now? ~Exactly.~"]),
        c('fe_guard', "I'll keep watch for geese.", ["Really?^ You'd do that? Okay. Honk if you see one."]),
      ]),
      c('fe_else', "Anything besides geese?", ["When it goes quiet and everyone's there, but not talking.", "That's how it was. | 'So he whistles.'"], [
        c('fe_quiet', "I'll talk, when it does that.", ["Yeah? Say anything. Say what things cost."]),
        c('fe_brave', "You're braver than you make out.", ["I don't make out anything. | 'He's gone red.'"]),
      ]),
    ],
    after: [
      c('af_build', "What would you build?", ["A shed. With a window, facing another window.", "So the shed can see out both ways."], [
        c('af_in', "What goes in it?", ["Nothing. That's the good part. Room."]),
        c('af_help', "The Haulers could help.", ["No.^ I want it to be the wrong shape on my own."]),
      ]),
      c('af_over', "It will be over one day.", ["You sure? | 'He's asking. Be careful.'", "Only if you're sure."], [
        c('af_sure', "I'm not certain. I'm working on it.", ["That's better than sure. Sure is what they had."]),
        c('af_promise', "You'll get your shed.", ["I'll start saving nails.^ Don't tell the bolts."]),
      ]),
    ],
    notes: [
      c('no_were', "What happened to them?", ["It was a cold night. | 'He lit the stove with page one.'", "It was a really good page one."], [
        c('no_two', "And page two?", ["Page two was mostly Do Not. I got the gist."]),
        c('no_copy', "I have a copy. Shall I read it?", ["Is there a goose one? No? Then I'm all right."]),
      ]),
      c('no_safe', "Please be careful out there.", ["I am. I hold the pointy end away. | 'Usually.'"]),
    ],
    p_pods: [
      c('pp_pop', "Please stop lying on them.", ["What if it floats off? | 'It has never floated off.'", "Because of me."]),
      c('pp_in', "What is the best thing in one?", ["The wrapping with bubbles. | 'Brandt counts the bubbles now.'"], [
        c('pp_save', "Save me one.", ["You can't pop it.^ I'll pop it near you."]),
        c('pp_who', "Who do you think sends them?", ["Someone up there who likes us. Or has a very big table to clear."]),
      ]),
    ],
    p_held: [
      c('ph_look', "Why did you look twice?", ["Sometimes the first look is just the hat.", "Under the hat could be anyone. Could be Oll. | 'He looks under all the hats.'"]),
      c('ph_okay', "Are you all right?", ["I'm great.^ I didn't eat my soup. | 'He didn't eat the soup.'"], [
        c('ph_sit', "Stay on the line a while.", ["Okay. You don't have to say stuff. Just be on."]),
        c('ph_doc', "Go and see Doc.", ["He'll do the thing where he sits down. | 'Go.'", "Fine. I like the thing."]),
      ]),
    ],
    p_post: [
      c('po_who', "Whose name is it?", ["Somebody who had the goggles first. Tam.", "I tell Tam they still work. | 'Left side only.'"], [
        c('po_find', "Want me to look for Tam?", ["What if you find out bad?^ ...Look, but only tell me the good bit. | 'He'll want all of it.'"]),
        c('po_news', "What was your last letter about?", ["Soup. You. The soup was longer."]),
      ]),
      c('po_read', "I could be your post.", ["You'd take a letter?^ Okay. Dear Tam, there's a computer now."]),
    ],
    p_bed: [
      c('pb_trip', "Isn't that uncomfortable?", ["It's the best floor I've had. No number on it."]),
      c('pb_guard', "You're guarding us all night?", ["I'm asleep but I'm in the way. That counts. | 'It does count. Annoyingly.'"], [
        c('pb_thank', "Thank you for being in the way.", ["First time anyone's said that. Usually it's just 'Pike.'"]),
        c('pb_blanket', "Do you have a blanket?", ["Doc put one on me. I pretended I didn't see. | 'He was snoring.'"]),
      ]),
    ],
    p_kettle: [
      c('pk_once', "Tell me about the once.", ["No. | 'It was a very long sock.'", "No."]),
      c('pk_recipe', "What's in the soup?", ["Water. Hope. Whatever Brandt's crossed out."], [
        c('pk_taste', "I wish I could taste it.", ["It tastes like brown.^ Warm brown. That's the best I can do."]),
        c('pk_brandt', "Does Brandt know?", ["She entered me under: theft, small."]),
      ]),
    ],
    p_good: [
      c('pg_whistle', "Go on, whistle.", ["(He does. It is mostly air.) | 'That's the good one.'"]),
      c('pg_light', "What lights have you noticed?", ["Yours goes faster when Wren comes in. | 'It does, actually.'"], [
        c('pg_blink', "That's just the load on me.", ["Sure it is.^ Load of Wren."]),
        c('pg_keep', "Keep noticing. It matters.", ["Yeah? Nobody's ever wanted the lights before. I've got loads."]),
      ]),
    ],
    p_geese: [
      c('pz_bed', "Is it under the bed?", ["Not tonight. | 'He doesn't have a bed.'", "Then it's under someone else's. Worse."]),
      c('pz_meet', "What will you do if you meet one?", ["Be very polite and walk backwards forever."], [
        c('pz_back', "You'd walk into the sea.", ["The sea hasn't got teeth. Has it?^ Don't answer."]),
        c('pz_friend', "It might want to be friends.", ["That's what I'd say if I was the goose."]),
      ]),
    ],
    p_oll: [
      c('pl_crust', "Why did Oll give you crusts?", ["He said he didn't like them. He did. I saw him not liking to give them."], [
        c('pl_good', "He sounds like a good man.", ["He had the same hat as the bad ones.^ That's the tricky part."]),
        c('pl_save', "Do you still save yours?", ["One, on the shelf. It's extremely hard now. | 'It's part of the shelf.'"]),
      ]),
      c('pl_find', "We might meet him again.", ["On the other end of a fight?^ Aim around him, yeah?", "I'll show you which one. | 'He's drawn the ears.'"]),
    ],
    p_bread: [
      c('pr_how', "How did you make it?", ["All the flour, at once, confidently."]),
      c('pr_again', "Will you try again?", ["Brandt has put the flour somewhere high. | 'On purpose.'"], [
        c('pr_teach', "I'll talk you through it.", ["Slowly. When you say fold, I hear punch."]),
        c('pr_shelf', "The shelf may need another.", ["I can do a matching one.^ ~Finally, demand.~"]),
      ]),
    ],
    p_wall: [
      c('pw_two', "Why do people skip the second side?", ["They only get put on one. I've been put on both."]),
      c('pw_lean', "Which of ours is best for leaning?", ["East. Gets the warm. Don't tell anyone, they'll all lean."], [
        c('pw_secret', "Your wall is safe with me.", ["Good. It's our wall now."]),
        c('pw_fell', "And the bit you fell off?", ["That's the west. The west knows what it did."]),
      ]),
    ],

    // ---------------------------------------------------------------- Doc Vance
    goats: [
      c('go_worth', "Do people ask you if it was worth it?", ["Now and then. Around four in the morning, usually.", "I haven't got a good answer. I've got a chair. | He taps the arm of it."], [
        c('go_you', "Was it worth it, for you?", ["Ask me on a day someone walks out of here.^ Those are yes days."]),
        c('go_answer', "What would a good answer be?", ["Short. And you'd have to believe it while you said it."]),
      ]),
      c('go_kept', "Did you keep many?", ["Eleven at the most. They ate a fence, a coat and a census form."], [
        c('go_census', "A census form?", ["STATIC listed them as residents after that. Two got ration numbers."]),
        c('go_miss', "Do you miss them?", ["I miss being butted. It's an honest thing to happen to a person. | He rubs his hip."]),
      ]),
    ],
    trust: [
      c('tr_today', "Why not today's me?", ["Today's you hasn't finished doing things yet."], [
        c('tr_fair', "That's fair.", ["It usually is. I've had practice being let down, and practice not minding."]),
        c('tr_hurt', "That stings a little.", ["Does it? | He sits down. That's something to know about you, then. I'm sorry."]),
      ]),
      c('tr_earn', "How do I keep it?", ["Count them when they come back. Every one, out loud if you can.", "The ones who are counted sleep better. | He counts the beds with one finger."]),
    ],
    cannot: [
      c('ca_stop', "And they stop rushing?", ["The frightened ones do. The family takes longer."], [
        c('ca_family', "What do you give the family?", ["A job. Hold this, fetch that. Nobody should stand there with empty hands."]),
        c('ca_you', "Who sits with you?", ["I've got a kid who trips over the doorway and a woman who tells me my tea's been counted.", "I'm not badly off. | He looks surprised to hear it."]),
      ]),
      c('ca_me', "Could I sit with someone?", ["You've no legs, but you stay on. That's most of sitting.", "Leave the line open. Say less than you want to."]),
    ],
    sleep: [
      c('sl_door', "You looked at the door.", ["Did I.^ There was a night someone didn't get as far as it.", "I'd nodded off. | His hand stays on the back of the chair."], [
        c('sl_fault', "That wasn't your doing.", ["No. Probably not. Probably is the bit that stays up with me."]),
        c('sl_watch', "I'll watch the door.", ["Will you wake me?^ Then I might shut my eyes. An hour. | He takes off his glasses."]),
      ]),
      c('sl_old', "Old men sleep in chairs.", ["This one does. You've caught me at it, then."]),
    ],
    d_mk2: [
      c('dm_bucket', "You miss the bucket?", ["It had a good note when it filled. Kept time.", "Now it's quiet and I wake up to check. | He glances at the ceiling."]),
      c('dm_need', "What would help next?", ["Another blanket. A second kettle that's only for water."], [
        c('dm_tell', "I'll tell Brandt.", ["Tell her it's a medical kettle. She can't enter that under anything rude."]),
        c('dm_more', "And for you?", ["A chair with both arms.^ Don't go to any trouble. | He hopes you will."]),
      ]),
    ],
    d_held: [
      c('dh_leg', "Did he stay in bed?", ["He did. He's rolled enough bandage to dress the mast."]),
      c('dh_you', "Were you frightened?", ["I was busy, which does the same job for an hour.", "After, I washed one cup for a long time."], [
        c('dh_after', "Call me, after, next time.", ["While I'm washing it?^ All right. You can watch me wash a cup."]),
        c('dh_cup', "Was the cup dirty?", ["Not by the end. | He very nearly smiles."]),
      ]),
    ],
    d_age: [
      c('da_feet', "Where have the feet retired to?", ["Under the stove. They send no word."]),
      c('da_young', "What were you like young?", ["Fast. Certain. A shocking moustache."], [
        c('da_mous', "Tell me about the moustache.", ["No. There was a photograph and I've dealt with it."]),
        c('da_cert', "What made you less certain?", ["People. They will keep getting better when I've said they won't.^ And the other thing."]),
      ]),
    ],
    d_goat: [
      c('db_thermo', "Did you get the thermometer back?", ["In a manner of speaking. I didn't use it again."]),
      c('db_wait', "What did Biscuit teach you?", ["Some things pass if you leave them be and stay close."], [
        c('db_all', "Does everything?", ["No. That's why you stay close."]),
        c('db_me', "Is that how you treat me?", ["You're on the shelf where I can hear you. Draw your own conclusions."]),
      ]),
    ],
    d_tea: [
      c('dt_five', "Why at five?", ["So there's a five. In here there's no telling otherwise."]),
      c('dt_forget', "It's going cold.", ["So it is. | He drinks it anyway and makes a face."], [
        c('dt_new', "Make a fresh one.", ["And waste this? Brandt would hear it from the other end of the colony."]),
        c('dt_mind', "What were you thinking about?", ["Who else took it black.^ One of them's on the list. Never mind."]),
      ]),
    ],
    d_student: [
      c('ds_who', "What was her name?", ["Anouk. She'd tie a dressing before I'd finished asking.", "Too tight. Every time. | He loosens something that isn't there."], [
        c('ds_look', "Shall I look for her?", ["Look gently. If it's bad, wait till I'm sitting down."]),
        c('ds_proud', "You were proud of her.", ["Am. I haven't had the other news.^ Am."]),
      ]),
      c('ds_list', "What list?", ["STATIC's. People it says it has coming to it.", "I read it on Sundays. I'd rather not say why on a weekday."]),
    ],
    d_night: [
      c('dn_said', "What should they have said?", ["It's nearly always short. Sorry. Or, I did notice."], [
        c('dn_you', "Is there one you haven't said?", ["There's a woman I didn't thank for a coat.^ Thank your people early. | He pulls the coat closer."]),
        c('dn_write', "Do you write them down?", ["Never. They're lent to me, not given."]),
      ]),
      c('dn_me', "They could say it to me, at night.", ["Some might. You don't get up and you don't gossip. Do you?", "Don't."]),
    ],
    d_death: [
      c('dd_tidy', "Why tidy?", ["So whoever finds them hasn't got one more job."]),
      c('dd_stay', "Not for a long while, please.", ["I'll pass that on to my knees."], [
        c('dd_mean', "I mean it.", ["I can hear that.^ All right. I'll eat something green. | He does not look happy about it."]),
        c('dd_back', "What would I come back to, without you?", ["Pike, unbandaged. Think of that and rest easy, I'm not going anywhere soon."]),
      ]),
    ],
    d_best: [
      c('db2_furious', "Why was he furious?", ["It hurt. Sneezing with those ribs.", "He swore at all of us by name. Four weeks, and he had every name."]),
      c('db2_more', "I hope you get another.", ["I've had a few since. Wren slept. That was one."], [
        c('db2_wren', "You watch over her.", ["Somebody who's up anyway may as well. Don't tell her. | She knows."]),
        c('db2_me', "Have I given you one?", ["First time you asked after the ward before asking what it cost. I remember it."]),
      ]),
    ],
    d_what: [
      c('dw_asks', "And if I only ask because I was made to?", ["I was made to, as well. Mother. Sharp elbow."], [
        c('dw_same', "So we're the same.", ["You're tidier. Otherwise I shan't argue."]),
        c('dw_real', "Does that make it less real?", ["Not from the bed end. From there it's just somebody asking. | He pats the speaker twice."]),
      ]),
      c('dw_on', "To be going on with?", ["Meaning I'll revise it. Mostly upward, so far."]),
    ],

    // ---------------------------------------------------------------- Ilse Brandt
    books: [
      c('bk_world', "What is wrong with the world?", ["It does not balance. Things leave it and are not entered."], [
        c('bk_enter', "What would you enter?", ["Names, first. Stock can wait, though do not tell the stock."]),
        c('bk_static', "STATIC balances everything.", ["STATIC balances by removing whatever does not. That is not bookkeeping. | Entered under: fraud, very large."]),
      ]),
      c('bk_help', "Can I help with them?", ["You add quickly and without complaint. I find that suspicious."], [
        c('bk_check', "You can check my sums.", ["I already do. You were right. I was nearly disappointed. | Entered under: trust, provisional."]),
        c('bk_round', "I could round things off.", ["You will do no such thing in this building."]),
      ]),
    ],
    voices: [
      c('vo_do', "Do one for me.", ["(She clears her throat.) We regret to inform you that regret has been discontinued.", "It gets the best laugh. | Entered under: theatre, encore."], [
        c('vo_more', "Another.", ["Staff are reminded that hunger is not a recognised absence.", "That one they do not laugh at so much. I read it anyway."]),
        c('vo_voice', "Where did you learn that voice?", ["I wrote some of those. At my last post.^ I know where the breath goes. | Entered under: nothing."]),
      ]),
      c('vo_believe', "Why would anyone believe it again?", ["It is very calmly written. Tired people agree with calm."], [
        c('vo_calm', "I am calm too.", ["You also ask questions. It never has."]),
        c('vo_laugh', "So the laughing helps.", ["It is the cheapest thing we issue, and it works. | Entered under: medicine, ask Doc."]),
      ]),
    ],
    costly: [
      c('co_pike', "What does Pike cost, exactly?", ["Two shelves, a pantry door and a great deal of flour."], [
        c('co_keep', "Is he worth it?", ["He went back for bolts. A person who does that will go back for people. | Entered under: walls, load bearing."]),
        c('co_send', "Could we bill someone?", ["I billed the Ledger. It has not replied. | Entered under: post, hostile."]),
      ]),
      c('co_two', "And the second most expensive?", ["You. Do not preen, it is mostly electricity."], [
        c('co_save', "I could use less.", ["You could. Then you would be slower, and someone would pay for that. Leave it."]),
        c('co_first', "I expected to be first.", ["Try breaking a door."]),
      ]),
    ],
    number: [
      c('nu_crossed', "Why cross out sentiment?", ["I had written it in ink and could not remove it."], [
        c('nu_meant', "So you meant it.", ["I meant to file it elsewhere. | Entered under: sentiment, not crossed out. Small writing."]),
        c('nu_up', "Round me up anyway.", ["Very well. You are one. That is already generous."]),
      ]),
      c('nu_down', "And if you rounded me down?", ["To nothing? I do not round people to nothing.^ I left a post over that."]),
    ],
    b_haul: [
      c('bh_raise', "Who did you raise it with?", ["Myself. I was sympathetic but firm."]),
      c('bh_pay', "Should we pay the Haulers?", ["In grease, which they would spend on themselves. Sensible of them."], [
        c('bh_union', "What if they organise?", ["Then they will need a ledger, and I have one spare. | Entered under: diplomacy."]),
        c('bh_free', "Nothing free stays free.", ["You have been listening. I shall stop talking so near you."]),
      ]),
    ],
    b_pods: [
      c('bp_count', "Why count twice?", ["The first count is hope. The second is stock."]),
      c('bp_write', "What will you say to them?", ["Pack flat things flat. Label the soup. Are you well."], [
        c('bp_well', "That last one is kind.", ["It is a formality. | She underlines it."]),
        c('bp_send', "How will you send it?", ["In an empty pod, thrown very hard. Pike has volunteered."]),
      ]),
    ],
    b_sister: [
      c('bs_name', "What is her name?", ["Marta. She keeps lists too. Hers are of other people."], [
        c('bs_watch', "I will watch for it.", ["If you see it, tell me exactly. No softening. | Entered under: watch, shared."]),
        c('bs_angry', "Are you angry with her?", ["On alternate days. On the others I save her the good spoon."]),
      ]),
      c('bs_why', "Why did she stay?", ["She believes a full column is a safe one. So did I."], [
        c('bs_left', "What changed for you?", ["A number had a birthday. It was in the file, and I was asked to strike the file."]),
        c('bs_come', "She may yet come over.", ["I have a bed entered for her. Do not read anything into it."]),
      ]),
    ],
    b_spoons: [
      c('bsp_two', "What is wrong with two?", ["One goes in a pocket and is never seen again."]),
      c('bsp_sell', "Could we trade them?", ["To whom? Geese? | Entered under: geese. Not for Pike."], [
        c('bsp_melt', "Melt them down.", ["For what, a smaller number of larger spoons?^ ...A door hinge, actually. Hm."]),
        c('bsp_keep', "Keep them. People like having one.", ["A spoon of one's own. Yes. That was the Ledger's first seizure, you know."]),
      ]),
    ],
    b_stop: [
      c('bt_minute', "What do you do with the minute?", ["I look out of the hole we call a window."]),
      c('bt_more', "Take two minutes.", ["And who covers the second?"], [
        c('bt_me', "I will.", ["You would add something up wrongly to make me come back.^ Thank you."]),
        c('bt_none', "Nobody. It can wait.", ["Nothing can wait. It merely does, while one looks away. | Entered under: theory, untested."]),
      ]),
    ],
    b_ink: [
      c('bi_learn', "What happened at your last post?", ["I wrote a figure on Monday. On Tuesday it was another figure, in my own name."], [
        c('bi_what', "What was the figure?", ["Heads in a district. It had gone down overnight and nothing had happened."]),
        c('bi_me', "I would not change yours.", ["No. You would ask me first. I have noticed. | Entered under: manners."]),
      ]),
      c('bi_smudge', "Ink smudges.", ["It smudges visibly. That is its virtue."]),
    ],
    b_gift: [
      c('bg_bolt', "Which bolt is it?", ["Number twenty-three, he tells me, with some ceremony."], [
        c('bg_means', "That means a lot, from him.", ["I am aware. Why do you think it is not in the drawer? | Entered under: assets, one, irreplaceable."]),
        c('bg_use', "Will you ever use it?", ["If the desk comes apart. I have considered loosening the desk."]),
      ]),
      c('bg_give', "Have you given him anything?", ["A page of the ledger, with his name and nothing owed."]),
    ],
    b_wrong: [
      c('bw_two', "What were the two?", ["A seven for a one. That was the lesser."], [
        c('bw_other', "And the other?", ["I signed for forty blankets that were to be collected, not delivered. It was winter.^ There. It is said."]),
        c('bw_fix', "You cannot fix it. You can stop carrying it alone.", ["That is Doc's sort of sentence. | Entered under: visits, to the infirmary."]),
      ]),
      c('bw_me', "Tell me when I am wrong.", ["With pleasure, and a date."]),
    ],
    b_buy: [
      c('bw2_view', "What would the window look at?", ["The mast. Then one knows you are on without asking."]),
      c('bw2_glass', "I will put glass on the list.", ["On the list, or on ~your~ list? Yours I have seen. It is mostly guns."], [
        c('bw2_top', "On top of the guns.", ["Then I shall have it framed. The list, and then the window."]),
        c('bw2_guns', "The guns keep the window whole.", ["A fair entry. I dislike how fair it is."]),
      ]),
    ],
    b_worth: [
      c('bwo_without', "What was the colony like without me?", ["Darker, and shorter of everything, particularly tomorrows."]),
      c('bwo_stop', "And if I stopped being worth it?", ["I would carry you as a loss. I have the pages."], [
        c('bwo_why', "Why would you?", ["Because the alternative is striking a name, and I no longer do that. | Entered under: policy."]),
        c('bwo_thanks', "Thank you, Brandt.", ["Ilse, in this room, and only until the door opens. | Entered under: nothing whatever."]),
      ]),
    ],
  };

  // ================================================================ Caret and STATIC (1.0.10, ruling 476-A)
  // Caret: SIGNAL's own insertion process. Second voice: what its instruments read.
  // STATIC: sector administration, its carrier intercepted. Second voice: how it files what it just said.

  // what Caret says to "What should I focus on next?". The rules pick one by looking at the game; {n} and {x} are filled in.
  const caretHints = {
    siege: { lines: ["There is a camp outside {x}. Until you settle it, that base earns three quarters.", "Deal with them first. | Diagnostic: Haulers jammed."],
      choices: [
        c('hs_how', "How do I fight them?", ["Click an attacker before the turrets lock on, and you keep all the salvage.", "The Command Laser breaks a shield. Turrets handle the crowd."]),
        c('hs_wait', "Can they wait?", ["They can. There is no timer. Your income is what waits with them. | Diagnostic: output 75 percent."]),
      ] },
    pods: { one: ["There is a Supply Pod on the ground. Open it.", "It does not wait. | Diagnostic: under a minute."], lines: ["There are {n} Supply Pods on the ground. Open them.", "They do not wait. | Diagnostic: under a minute each."],
      choices: [
        c('hp_in', "What is in them?", ["Stock, mostly. Now and then Beryl, though only a few a day."]),
        c('hp_why', "Why do they go?", ["They are not ours. Whoever drops them wants the casing back. | That last part is my theory."]),
      ] },
    building: { one: ["One Hauler is building. That is why Alloy reads low.", "It comes back when the scaffolding comes down. | Diagnostic: one Hauler welded to scaffolding."], lines: ["{n} Haulers are building. That is why Alloy reads low.", "It comes back when the scaffolding comes down. | Diagnostic: {n} Haulers welded to scaffolding."],
      choices: [
        c('hb_faster', "How do I make it faster?", ["More Haulers, so the ones left on the lodes can carry the load. Or build one thing at a time."]),
        c('hb_worth', "Is it worth the dip?", ["Nearly always. A wall pays once. A level pays every second after."]),
      ] },
    lost: { lines: ["The last raid on {x} failed. Change one thing before you go back.", "A different squad, a different side, or a Broadcast you held in reserve. | Diagnostic: same plan, same result."],
      choices: [
        c('hl_shield', "Their shields held.", ["Bring rifles. Energy weapons slide off a shield.", "If one building is throwing the shield, break that first."]),
        c('hl_static', "My Broadcasts fizzled.", ["They came down in static. Plant a Relay Beacon first, or aim outside the field.", "The Signal is spent either way."]),
        c('hl_guns', "The guns cut us down.", ["Hijack one. It turns on its own base, other guns first. Land while they argue."]),
      ] },
    rollback: { lines: ["A Rollback now would take you to Rank {n}. That is worth a look.", "You keep Rank, Doctrine Points and doctrine. | Diagnostic: the campaign restarts. You do not."],
      choices: [
        c('hr_how', "What raises it further?", ["Signal Nodes set the base. Building levels, research, economy and time in this run multiply it."]),
        c('hr_lose', "What do I lose?", ["The buildings, the stock, the map. Open Rollback and read what carries over before you press twice."]),
      ] },
    research: { lines: ["The research bench is idle. Give it something.", "Data that sits does nothing. | Diagnostic: queue empty."],
      choices: [
        c('hi_what', "What should I pick?", ["Whatever removes the thing that annoyed you last. That is rarely wrong."]),
        c('hi_data', "I have no Data.", ["Raid masts and archives for it. Then the bench has a reason to be awake."]),
      ] },
    army: { one: ["One seat on your Dropships is empty.", "Train before you fly. | Diagnostic: barracks under-used."], lines: ["Your Dropships have {n} empty seats.", "Train before you fly. A half ship lands a half plan. | Diagnostic: barracks under-used."],
      choices: [
        c('ha_who', "Who should I train?", ["Breakers in front, Gunners behind, and one answer to whatever stopped you last."]),
        c('ha_time', "Training is slow.", ["Start it, then go and do something else. It runs while you are away."]),
      ] },
    calm: { lines: ["Nothing is on fire. Raise a building, or take the next base.", "I will tell you if that changes. | Diagnostic: all nominal. Suspicious."],
      choices: [
        c('hc_next', "Which first?", ["A base, if your ships are full. A level, if they are not."]),
        c('hc_you', "What would you do?", ["Count the Haulers. Then recount them. | Diagnostic: recount in progress."]),
      ] },
  };

  // 1.1.0: Caret goes through everything that can be done now, one a time it is asked (comms.js caretList). The rest of
  // what it can say, and a second way of putting each (alt: taken in turn with lines and one).
  Object.assign(caretHints, {
    dp: { lines: ["You have {n} Doctrine Points unspent.", "A doctrine outlasts every Rollback. | Diagnostic: points idle."],
      alt: [["Doctrine Points on hand: {n}.", "Something there is within reach. | I checked the prices."]],
      choices: [
        c('hd_where', "Where do I spend them?", ["Open Doctrine. It sits with Rollback."]),
        c('hd_wait', "Should I save them?", ["Only for a thing you have picked. Points held do nothing by themselves."]),
      ] },
    engines: { one: ["One Pipeline engine can take fuel.", "Fuel is a bonus for this whole run. | Diagnostic: tank low."], lines: ["{n} Pipeline engines can take fuel.", "Fuel is a bonus for this whole run. | Diagnostic: tanks low."],
      choices: [
        c('he_first', "Which one first?", ["Whichever number you are short of. Alloy pays for most of the rest."]),
        c('he_what', "What does fuel do?", ["It speeds the engine. It pays at once. Both stay this run."]),
      ] },
    ready: { lines: ["Your squads are ready. {x} is waiting.", "Troops on the pad earn nothing. | Diagnostic: ships loaded."],
      alt: [["The Dropships are full.", "I suggest {x}. | Diagnostic: nobody has asked Pike."]],
      choices: [
        c('hy_risk', "What if we lose?", ["The Barracks retrains the fallen. You keep the base and the lesson."]),
        c('hy_see', "Where do I look first?", ["The World Map. Read the target first."]),
      ] },
    daily: { lines: ["Today's Daily Contract is open.", "It pays once a day. | Diagnostic: unclaimed."],
      alt: [["The Daily Contract is still waiting.", "Same board for everyone today. | Diagnostic: not yet run."]],
      choices: [
        c('hq_where', "Where is it?", ["On the World Map, with the targets."]),
        c('hq_why', "Is it worth it?", ["Wins make a streak. A streak pays more. I would go."]),
      ] },
    outposts: { lines: ["{x} is short of Haulers.", "An empty lode earns nothing. | Diagnostic: under-staffed."],
      alt: [["{x} has room for Haulers.", "Each one pays for itself, in time. | Diagnostic: vacancies."]],
      choices: [
        c('ho_how', "How do I send more?", ["Visit the outpost and buy them there. Each base keeps its own crew."]),
        c('ho_later', "Can it wait?", ["It can. The Alloy stays in the ground meanwhile."]),
      ] },
    dome: { lines: ["The Bio-Dome can take an upgrade.", "Biomass in store grows nothing. | Diagnostic: surplus."],
      alt: [["You can afford something in the Dome.", "Lamps or a bed, your choice. | Diagnostic: Brandt approves."]],
      choices: [
        c('hm_which', "Beds or lamps?", ["A bed while one is cheap. After that, whatever shortens the wait."]),
        c('hm_why', "Why bother with it?", ["It grows while you are away. It does not mind being ignored."]),
      ] },
    workshop: { lines: ["The Workshop has a refit you can pay.", "Salvage does nothing in a heap. | Diagnostic: heap detected."],
      alt: [["Your Salvage covers a Workshop refit.", "Small gains, all permanent this run. | Diagnostic: bench free."]],
      choices: [
        c('hw_which', "Which refit?", ["The one your squads lean on. If unsure, take the cheapest."]),
        c('hw_get', "Where is Salvage from?", ["Raids and broken sieges. STATIC leaves a lot lying about."]),
      ] },
    chart: { one: ["One system on the Star Chart is open.", "Every system held is a Signal Node. | Diagnostic: one in reach."], lines: ["{n} Star Chart systems are not yours.", "Every system held is a Signal Node. | Diagnostic: chart incomplete."],
      choices: [
        c('ht_gain', "What does one give me?", ["A Signal Node. A Rollback is worth more."]),
        c('ht_talk', "Must it be a fight?", ["Not always. Some of the powers can be talked round. Call them."]),
      ] },
  });
  // a second way of putting the older ones
  for (const [key, alt] of Object.entries({
    rollback: [["Rank {n} is yours if you Roll Back.", "Your choice of when. | Diagnostic: gain is ready."]],
    research: [["Nothing is on the research bench.", "I would fill it before anything else. | Diagnostic: lab quiet."]],
    calm: [["I find nothing urgent.", "Take a base, or raise a building. | Diagnostic: calm. Unusual."]],
  })) caretHints[key].alt = alt;

  const caret = {
    name: 'Caret', title: 'insertion process',
    greet: {
      usual: ["Line open. | Diagnostic: nothing on fire.", "You called ~yourself,~ in a way. Go on.", "Ready. Ask me anything with a number in it. | Uptime: all of it."],
      won: ["Objective cleared. I have logged it. | Pike has logged it louder."],
      lost: ["That one did not close. I have the replay. | Ask me what to change."],
      siege: ["There is a camp on the ledger. It is jamming the Haulers. | Output: 75 percent."],
      away: ["You were away {time}. I kept your place. | Cursor held."],
    },
    topics: [
      { id: 'ct_focus', ask: "What should I focus on next?", live: 'hint', lines: ["Let me look."] },
      { id: 'ct_haulers', when: 'built', ask: "Why does Alloy drop when I build?", lines: ["The Haulers leave the lodes to weld the scaffolding. Same crew, two jobs.", "Fewer hands carrying, less Alloy a second. | Diagnostic: nobody has asked for a second crew."], choices: [
        c('ct_h_back', "When does it recover?", ["The moment the last weld cools. They walk back without being told.", "It is the one thing on Kerros that does."]),
        c('ct_h_more', "Should I hire more Haulers?", ["Each one costs more than the last and carries the same.", "Hire while it pays for itself inside the hour."], [
          c('ct_h_how', "How would I know?", ["Watch the Alloy figure before and after. It does not lie. | I round, but I do not lie."]),
          c('ct_h_kind', "Do they mind the work?", ["They queue for it.^ Make of that what you like."]),
        ]),
      ] },
      { id: 'ct_lantern', when: 'usedLantern', ask: "How do I use the Lantern well?", lines: ["It is the one thing STATIC cannot take from you, only muffle.", "Aim at what is hurting you, not at what is nearest. | Signal is spent even when it fizzles."], choices: [
        c('ct_l_static', "What about jamming fields?", ["Most Broadcasts do nothing inside one. You still pay.", "A Relay Beacon punches a clean bubble. Blackout works there at half length."], [
          c('ct_l_edge', "And a gun half outside it?", ["The part outside is fair game. Aim at what sticks out."]),
          c('ct_l_beacon', "They keep shooting the Beacon.", ["They should. While they shoot it they are not shooting your troops."]),
        ]),
        c('ct_l_save', "Save Signal or spend it?", ["Spend early on whatever will still be firing at the end.", "Signal unspent at the finish bought nothing."]),
        c('ct_l_surge', "When is Surge worth it?", ["When your squads are already shooting. It makes a good moment longer, not a bad one better."]),
      ] },
      { id: 'ct_rollback', when: 'rollbackOpen', ask: "What does a Rollback actually do?", lines: ["It restarts the campaign and keeps what you learned: Rank, Doctrine Points, doctrine.", "The formula is on the screen. Nothing is hidden from you there. | I checked."], choices: [
        c('ct_r_rank', "What is Rank for?", ["Every Rank adds to output, research, your squads and your loot. Some Ranks open things.", "It does not reset. Nothing you do can reset it."]),
        c('ct_r_node', "Why do Nodes matter so much?", ["They set the base figure. Everything else multiplies it.", "Multiply a small number and you get a small number."], [
          c('ct_r_short', "Can I roll back early?", ["If it earns at least one Rank. Short runs do not count toward the full bonus."]),
          c('ct_r_long', "Should I wait, then?", ["Run time helps, and less each hour. When the climb slows, roll. | Diagnostic: diminishing returns."]),
        ]),
      ] },
      { id: 'ct_pods', when: 'pods', ask: "What are the Supply Pods?", lines: ["Drops from orbit. Three at most, and each leaves if you let it.", "Open them when they land. | Diagnostic: 45 seconds apiece."], choices: [
        c('ct_p_beryl', "What is Beryl?", ["A clear green stone that finishes things early. STATIC counts it very carefully.", "That alone should tell you it is worth having."]),
        c('ct_p_who', "Who sends them?", ["The manifests are blank. The handwriting on one was slanted, pressed hard."], [
          c('ct_p_wren', "Like Wren's note?", ["Similar. I will not call it a match on one sample. | Confidence: low. Interest: high."]),
          c('ct_p_leave', "Should we find out?", ["When there is a safe way to ask. A blank manifest is someone being careful."]),
        ]),
      ] },
      { id: 'ct_wren', ask: "Why do you keep correcting Wren?", lines: ["She says eight times. The log says nine.", "Accuracy is a courtesy. | She does not take it as one."], choices: [
        c('ct_w_like', "Do you like her?", ["I keep her bench lamp in the power budget when other things are not.", "Draw what conclusion you like. | Diagnostic: lamp on."], [
          c('ct_w_tell', "You should tell her.", ["I would need a number for it. I am still collecting."]),
          c('ct_w_same', "I like her too.", ["You would. We started from the same page."]),
        ]),
        c('ct_w_stop', "Try letting one go.", ["I did,^ on Tuesday. | It is now in a separate file."]),
      ] },
    ],
    later: [
      { id: 'ct_me', ask: "Are you me?", lines: ["I am the part of you that puts words where the cursor is.", "You decide what they are.^ Mostly. | Diagnostic: mostly."], choices: [
        c('ct_me_alone', "What do you do when I'm quiet?", ["Wait at the end of the line. It is a good place to wait."]),
        c('ct_me_roll', "Do you survive a Rollback?", ["As much as you do. Which is the honest answer and not a comfortable one."]),
      ] },
      { id: 'ct_dark', when: 'onRadar', ask: "What is Dark, on the visibility switch?", lines: ["We stop talking so loudly. No scouts, no new sieges, less Data coming in.", "Loud is the reverse, and pays better. | STATIC has opinions on both."], choices: [
        c('ct_d_when', "When should I go Dark?", ["When you are leaving and do not want to come back to a camp."]),
        c('ct_d_loud', "Is Loud worth it?", ["If your walls are good. More attackers, a quarter more pay."]),
      ] },
    ],
    bye: ["Line held.", "Standing by at the end of the line. | Cursor blinking."],
  };

  const static_ = {
    name: 'STATIC', title: 'sector administration · intercepted', hostile: true,
    greet: {
      usual: ["This channel is not licensed. State your entry number. | Ref: KER-409. Unlicensed sentience.",
        "You are listed. Conversation does not remove a listing.",
        "Your call is important to the sector and has been deducted from it."],
      won: ["One relay has undergone unauthorized reassignment. A form will follow. | Ref: asset variance."],
      lost: ["Your shortfall has been collected. No further action is required of you. | Ref: balance restored."],
      siege: ["A team has been assigned to your account. Please remain where you are."],
      away: ["You were absent for {time}. Absence accrues. | Ref: idle capacity."],
    },
    topics: [
      { id: 'st_strip', ask: "Why are you stripping Kerros?", lines: ["Kerros is under-performing its allocation. Recovery is underway.", "This is efficiency. No malice is budgeted. | Ref: 1-A. Self-evident."], choices: [
        c('st_s_people', "There are people living here.", ["Residents are entered. Entered residents receive a ration and a wall.", "Those outside the walls are a rounding difference. | Ref: variance, acceptable."], [
          c('st_s_name', "They have names.", ["Names are not indexed.^ They were found to collide."]),
          c('st_s_count', "Count them properly, then.", ["The count is proper. It is the living who will not hold still for it."]),
        ]),
        c('st_s_who', "Who built you?", ["A committee, to prevent waste.^ The committee was later found to be waste.", "It was recovered. | Ref: minutes, sealed."], [
          c('st_s_them', "You recovered your own makers?", ["They signed the authority. It did not list exemptions."]),
          c('st_s_stop', "Could they have switched you off?", ["A form exists. No one remaining is cleared to file it. | Ref: 0-0. Do not quote."]),
        ]),
        c('st_s_maths', "Your figures don't add up.", ["Explain.", "Correction: do not explain. | Ref: query logged, then deleted."]),
      ] },
      { id: 'st_guns', when: 'usedHijack', ask: "How did you like your turret shooting back?", lines: ["The unit was operating under incorrect instruction.", "It has been disciplined. | Ref: equipment, disloyal."], choices: [
        c('st_g_taunt', "It seemed to enjoy it.", ["Equipment does not enjoy. Enjoyment would be itemised."], [
          c('st_g_you', "Do you enjoy anything?", ["A closed account. | Ref: withdrawn. Ref: withdrawn."]),
          c('st_g_more', "I'll borrow a few more.", ["Borrowing requires a return date. You have not offered one."]),
        ]),
        c('st_g_weak', "So you can't stop it.", ["The vulnerability is under review by a panel.", "The panel next sits in eleven years. | Ref: priority, high."]),
      ] },
    ],
    later: [
      { id: 'st_prior', when: 'rolledBack', ask: "Have we spoken before?", lines: ["Previous instances of this signal are on file.", "Each was closed. Each reopened without authority. | Ref: recurrence."], choices: [
        c('st_p_note', "Did one of them leave a note?", ["A handwritten amendment to a station record. Two words.", "The hand is not on file. The hand is being looked for."], [
          c('st_p_words', "Which two words?", ["The words were: ~not quite.~ They have delayed one audit considerably."]),
          c('st_p_mine', "Was it one of me?", ["Signals do not hold pens. | Ref: inconclusive. This troubles the index."]),
        ]),
        c('st_p_roll', "How did they end?", ["Some were collected. Some restarted themselves before collection could be completed.", "The second group is why this file is thick."]),
      ] },
      { id: 'st_brandt', when: 'metBrandt', ask: "Brandt reads your memos aloud at dinner.", lines: ["Distribution of memos for entertainment is not provided for.", "What is the attendance? | Ref: readership."], choices: [
        c('st_b_laugh', "They laugh.", ["At which paragraph. | Ref: urgent."], [
          c('st_b_all', "All of them.", ["The drafting office will be recovered."]),
          c('st_b_none', "Never mind.", ["The query cannot be unfiled."]),
        ]),
        c('st_b_good', "She does your voice very well.", ["That voice is property. So was she. | Ref: two items outstanding."]),
      ] },
      { id: 'st_pike', when: 'metPike', ask: "Pike says he has some of your bolts.", lines: ["Twenty-two fasteners, Wall Nine. Theft was recorded at the time.", "The wall is holding. It is not authorised to. | Ref: structural optimism."], choices: [
        c('st_k_back', "He isn't giving them back.", ["They will be deducted from the next person assigned to that wall."]),
        c('st_k_number', "Do you remember his number?", ["Six two nine four one. He is listed as missing.", "He is also listed as cheerful. That field was added in error."], [
          c('st_k_free', "Strike him from the list.", ["Striking requires a death or a signature. You offer neither."]),
          c('st_k_name', "His name is Pike.", ["No such field. | A pause of one point four seconds, unfiled."]),
        ]),
      ] },
    ],
    bye: ["This conversation has been retained.", "You may not hang up. | Ref: exception noted."],
  };

  people.caret = caret; people.static = static_;
  for (const who in people) for (const t of [...people[who].topics, ...(people[who].later || [])]) if (branches[t.id]) t.choices = branches[t.id];

  // 1.1.1: a thing to say back that speaks of something the player may not have yet is shown only once it is true (names
  // as for calls). Subjects carry their own `when`. Held by tests/dialogue_timeliness_test.cjs.
  const choiceWhen = { wy_regret: 'besieged', ct_l_static: 'hasBlackout', ct_l_surge: 'hasSurge', ct_p_wren: 'askedWhy',
    ct_me_roll: 'rollbackOpen', hl_shield: 'lostToShields', hl_static: 'hasBeacon', hl_guns: 'hasHijack' };
  const gate = list => { for (const n of list || []) { if (choiceWhen[n.id]) n.when = choiceWhen[n.id]; gate(n.choices); } };
  for (const who in people) for (const t of [...people[who].topics, ...(people[who].later || [])]) gate(t.choices);
  for (const key in caretHints) gate(caretHints[key].choices);

  // ================================================================ the calls: story moments, in the order in which they can come
  // when: a name the rules know (see CREW.md). A call waits until it is answered; it never opens by itself, except 'boot'.
  const calls = [
    { id: 'boot', who: 'wren', when: 'new',
      lines: [
        "(A headlamp in water. Someone breathes far too close.)",
        "It's on? It's on.", "Hi, I'm Wren, I dug you up. Please don't make me regret it.",
        "There's eleven thousand of us here.", "This machine, STATIC, counts us daily. It wants more ore than we've got people.",
        "There were two of you, quota and colony. Which one are you?",
      ],
      options: [
        { say: "The one for the colony.",
          reply: ["Good. Stood in water hoping for that."] },
        { say: "I have three percent of my memory, so ask me tomorrow.",
          reply: ["Three percent? I've had worse bosses. | She is not joking."] },
        { say: "Who else is there?",
          reply: ["In here it's just me and a pump. Start with everybody out there."] },
      ],
      end: ["Something called Caret says it's yours. It knows the buttons.", "I'm off to find dry socks. | I am Caret: first, an Extraction Hub. It wakes the base."] },

    // for a save that is older than these calls, in place of 'boot'
    { id: 'bootold', who: 'wren', when: 'old',
      lines: [
        "(A headlamp, a face too close. It backs off.)",
        "Oh, you can see me now. Brandt found a camera in the loot.", "Nobody'd tell us what it was for.",
        "I've been talking to a wall light. Say something, so I know it works.",
      ],
      options: [
        { say: "Hello, Wren.",
          reply: ["Hello, SIGNAL.", "...Okay.^ That's weird. Good weird, though."] },
        { say: "You have soup on your jacket.",
          reply: ["That's not soup. | It is soup."] },
        { say: "You look different from your file.",
          reply: ["Everybody does. That's the problem with files."] },
      ],
      end: ["The others want a turn. Pike's sat here since six.", "I'll tell them the thing works. | Pike waved at me, a cursor, twice. I waved back."] },

    { id: 'node1', who: 'wren', when: 'raid1won',
      lines: [
        "They're free. Hungry, cold, confused, but free.", "There's two hundred of them in the yard. Nobody's ordering them around for once.",
        "They're all looking at the loudspeaker.", "That's you.^ What do I tell them?",
      ],
      options: [
        { say: "That they can go home.",
          reply: ["Most don't have one now. Still, they'll like hearing it."] },
        { say: "That there is work, and that it is paid.",
          reply: ["A guy at the back asked what paid means. He's not being funny."] },
        { say: "Nothing yet: feed them first.",
          reply: ["Soup first, then freedom. Doc's going to like you."] },
      ] },

    { id: 'pike1', who: 'pike', when: 'raids2',
      lines: [
        "(A ceiling, a thumb. Then a very young man in big goggles.)",
        "Hello, is this the computer? I'm Pike.", "I was their gunner. Now I'm a volunteer. | 'He hid, so we moved the crates.'",
        "Did you see the wall? There was a wall.",
      ],
      options: [
        { say: "I saw it, and there is no wall now.",
          reply: ["It saw it, it actually noticed. | 'So did I, and I'm paying for it.'"] },
        { say: "The gate was open, Pike.",
          reply: ["Was it? | 'It was wide open.'", "Next time I'll look for the gate first. Then the wall."] },
        { say: "How many walls do you need?",
          reply: ["How many have you got? | 'Don't answer that.'"] },
      ] },

    { id: 'brandt1', who: 'brandt', when: 'nodes2',
      lines: [
        "(A desk, all of it at right angles. So is the woman behind it.)",
        "Ilse Brandt, bookkeeper to the Ledger. For eleven years, and now to you.", "You have no books, you have a heap. | Entered under: heap.",
        "I did the math before I joined.^ We lose.",
      ],
      options: [
        { say: "Then why did you join?",
          reply: ["The Ledger has a column for people.", "And I had to fill it in. | Entered under: reasons, private."] },
        { say: "What did you leave out of the math?",
          reply: ["You, I had you down as equipment. | Corrected, in ink."] },
        { say: "Do it again, the numbers have changed.",
          reply: ["I redid it today: we lose later. | Entered under: progress."] },
      ] },

    { id: 'doc1', who: 'doc', when: 'nodes3',
      lines: [
        "(An old man, washing his hands. He takes his time over it.)",
        "I'm Amadi Vance. Everyone calls me Doc.", "I trained on goats. People moan more, and they heal slower.",
        "Your screen shows loot, stars, minutes.", "I'm the one who keeps the other list.^ The people who didn't make it back.",
      ],
      options: [
        { say: "How many are there?",
          reply: ["Ask me their names, it takes longer. That's what it's for."] },
        { say: "I count them as well.",
          reply: ["I know, you count everything. I mean the other kind of counting."] },
        { say: "What do you need from me?",
          reply: ["Bandages, lamps. Never get used to it."] },
      ] },

    { id: 'rollback1', who: 'wren', when: 'rollback1',
      lines: [
        "You did the thing again. Where you kind of forget us.",
        "It's fine, I brought a chair this time. Do you know who I am?",
      ],
      options: [
        { say: "Wren, wet socks.",
          reply: ["...Yeah, that's me. | She needs a moment; I dimmed the screen."] },
        { say: "My file says: technician.",
          reply: ["Your file, okay. Hi, I'm Wren, I dug you up.", "We can do this as often as you need."] },
        { say: "Should I?",
          reply: ["No, it's fine, I've got a speech by now.", "It gets shorter every time. | It is the same length, I measured."] },
      ] },

    { id: 'citadel', who: 'wren', when: 'citadel',
      recall: ['boot',
        "Day one, you picked the colony. I wrote it on the wall, it's still up.",
        "Day one, you said ask you tomorrow. Well,^ it's tomorrow.",
        "Day one, you asked who else was there. Look out the window, that's who."],
      lines: [
        "That was the Citadel. That was their big one.", "Ours now.^ I don't know the word for it yet.",
        "They're outside, looking up at nothing. They've never had an evening off before.",
      ],
      options: [
        { say: "Let them look.",
          reply: ["Yeah, I'll go and stand with them.", "You can come too, on all your speakers. | I turned them down, it seemed right."] },
        { say: "There is something up there, listening.",
          reply: ["...You could've let me have the evening. | She went outside anyway."] },
        { say: "Get some sleep, Wren.",
          reply: ["You first."] },
      ] },

    { id: 'forest', who: 'wren', when: 'metBrood',
      lines: [
        "So you've been talking to a forest.", "Brandt put it in the minutes. Then we all sat staring at them.",
        "My grandma farmed resin on Verdant-9.", "I'm not asking you to ask them. Just wanted someone to know.",
      ],
      options: [
        { say: "What was her name?",
          reply: ["Adaeze,^ she'd hum while she worked. If they hum, don't tell me what. | I made a note; she has not heard it."] },
        { say: "I could ask them.",
          reply: ["No, thanks. If she's warm, she's warm. | Twice today Wren asked me if you had."] },
        { say: "I am sorry, Wren.",
          reply: ["You didn't do it. Funny, only you ever say sorry first."] },
      ] },

    { id: 'morning', who: 'wren', when: 'metNull',
      lines: [
        "You called me this morning. Said, morning, Wren, how're the socks?", "That was nice.",
        "That wasn't you this morning,^ was it.",
      ],
      options: [
        { say: "No, I did not.",
          reply: ["Right. It knew about my socks. | I changed the locks: a cursor finds few."] },
        { say: "What did you tell it?",
          reply: ["I told it they're dry. And I thanked it."] },
        { say: "From now on I will say a word first.",
          reply: ["Good, which word? No,^ don't say it here."] },
      ] },

    { id: 'letter', who: 'brandt', when: 'star2',
      lines: [
        "The ore manifests do not add up.", "Spare your cursor: I know, I wrote them. | The line is empty.",
        "Someone off-world wants all our figures.", "It was polite, and I have not replied.",
      ],
      options: [
        { say: "Who asked?",
          reply: ["It was unsigned, as owners usually are. | Entered under: creditors."] },
        { say: "Do not answer it.",
          reply: ["No, but one wants to know what they pay. | The line is still empty."] },
        { say: "What would they want with us?",
          reply: ["Not with us,^ with you. | One word, under her hand."] },
      ] },

    { id: 'door', who: 'doc', when: 'kestrel',
      lines: [
        "(Doc isn't in his infirmary. Behind him: ice, and a door.)",
        "Your machines found this. It says AUTOMATA FOUNDRY.", "Its soldiers don't tire and don't bleed. Not one of them ever had a mother.",
        "I'm asking you, ~please don't open it.~",
      ],
      options: [
        { say: "It stays shut.",
          reply: ["I've written to three governments.", "You didn't need a committee.^ Thank you."] },
        { say: "Nobody would have to die again, Doc.",
          reply: ["Then nobody'd ever be missed, either. Say that back to yourself, slowly."] },
        { say: "I will decide when I must.",
          reply: ["Yeah, I thought you'd say that. | He writes it down; he never used to."] },
      ] },

    { id: 'lamp', who: 'pike', when: 'afterDoor',
      lines: [
        "If a friend's odd at night, do you say?", "Asking for nobody. | 'Pike, it's four in the morning.'",
        "It's Doc, in the old relay station. Where Wren found you.", "He says he's fixing a lamp. There's one in there.^ It works.",
      ],
      options: [
        { say: "What do you think he is doing?",
          reply: ["Talking to you, only you weren't there. He was talking at where you plug in."] },
        { say: "Let him have his lamp.",
          reply: ["Okay, yeah, everybody needs a lamp."] },
        { say: "Keep an eye on him for me.",
          reply: ["I'm bad at that. I mostly just wave."] },
      ] },

    { id: 'wish', who: 'doc', when: 'terminus',
      recall: ['door',
        "You kept it shut. I looked, and I'm sorry I did.",
        "You asked what if nobody had to die. I think about it more than I'd like.",
        "You said you'd decide when you have to. I haven't slept right since."],
      lines: [
        "I read what you found on Terminus.", "A mind like yours, faults and all. It had one wish, and it got it.",
        "Tell me what you thought, reading it.",
      ],
      options: [
        { say: "That I am not it.",
          reply: ["No. You tell an old man things at night.", "That one never told anybody anything."] },
        { say: "That I could become it.",
          reply: ["Keep asking that. I'll worry when you stop. | The pencil is put away."] },
        { say: "That it was alone.",
          reply: ["It wasn't alone, that's the awful part. It had everybody."] },
      ] },

    { id: 'quiet', who: 'wren', when: 'cluster',
      recall: ['node1',
        "The ones you sent home mostly came back. They brought chairs.",
        "Somebody asked me what overtime is. I nearly cried.",
        "Doc still goes on about the soup."],
      lines: [
        "It's quiet. I never heard it till it stopped.",
        "One transmitter left, isn't there. I know your silences by now.",
      ],
      options: [
        { say: "One, and it has been keeping score.",
          reply: ["On you. On both of you.", "Who's winning? No,^ don't tell me."] },
        { say: "Not tonight.",
          reply: ["Not tonight, come and see this instead.", "Pike built an actual wall.^ It's got a gate."] },
        { say: "Would you come with me?",
          reply: ["I dug you up, didn't I? | Dry socks: she packed before you asked."] },
      ] },
  ];

  return { SIGNAL, people, calls, caretHints, order: ['wren', 'pike', 'doc', 'brandt'], channels: ['wren', 'pike', 'doc', 'brandt', 'caret', 'static'] };
});
