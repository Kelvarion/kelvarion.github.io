// Signal & Static: calls from the crew (F16, second part). Words only: no rules, no DOM.
// The story of Kerros, told face to face. A page may be "main | second voice". Pages in round brackets are what
// happens, not speech. The second voice is somebody else for each of the four:
//   Wren: Caret, SIGNAL's own insertion process.   Pike: an exasperated somebody in the next room, in quotation marks.
//   Doc: what he does while he talks.              Brandt: what she writes in the book.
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
        "That was the last one. The whole planet's yours.", "Ours.^ I don't know the word for it yet.",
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

  return { SIGNAL, people, calls, order: ['wren', 'pike', 'doc', 'brandt'] };
});
