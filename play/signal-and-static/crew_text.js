// Signal & Static: calls from the crew (F16, second part). Words only: no rules, no DOM.
// The story of Kerros, told face to face. A page may be "main | second voice". Pages in round brackets are what
// happens, not speech. The second voice is somebody else for each of the four:
//   Wren: Caret, SIGNAL's own insertion process.   Pike: somebody in the next room (mostly Brandt), in quotation marks.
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
          "Hey, still on, good. | She checks that every morning.",
          "Screwdriver in my mouth, one second.",
          "All quiet. I don't trust it, but I like it.",
          "Hi, no, nothing broke. I can call for nothing,^ and so can you.",
        ],
        won: [["We heard it, and Pike's telling it.", "It has got^ bigger."],
              "One more yard with nobody shouting. Well done, I mean it."],
        lost: ["They're back. Not all went wrong,^ but some did.",
               ["We lost that one, have a look at why.", "Then tell me it wasn't my cabling."]],
        siege: [["There's a camp outside the gate.", "I can see their kettle from here."]],
        away: ["You were gone for {time}. I left your light on. | She did keep it on."],
      },
      topics: [
        { id: 'before', ask: "What did you do before this?",
          lines: ["Relays, forty metres of cable, and me. Nobody to talk to, one screwdriver.", "Same now,^ except the cable answers."] },
        { id: 'why', ask: "Why did you dig me up?",
          lines: ["The form said the station was empty. Someone had crossed it out:^ not quite.",
                  "The ink was older than me. I never found out whose it was."] },
        { id: 'miss', ask: "What do you miss?",
          lines: ["Rain you don't have to measure."] },
        { id: 'caret', ask: "How do you get on with Caret?",
          lines: ["It corrects me while I'm still talking. | They need it most then."] },
      ],
      bye: ["Talk later, that's an order, sort of.", "Go on, I've got a pump to argue with.", "Bye, stay on, will you? | I will see to it."],
    },

    pike: {
      name: 'Pike', title: 'gunner, volunteer',
      greet: {
        usual: [
          ["Hello, computer, want anything blown up?", "Okay,^ I'll wait. | 'He has brought a sandwich.'"],
          "I polished the goggles. Everything is closer now.",
          "I'm not touching anything, look. | 'Now look behind him.'",
        ],
        won: ["That was the best one. The last one was also the best one.",
              ["Did you see me? First I was in front.", "Then I was on the roof. | 'Then on a stretcher,^ but he is fine.'"]],
        lost: [["We nearly had it. I nearly had it.", "It nearly had me. | 'He is proud of his plaster.'"]],
        siege: ["They brought tents, can I say hello? | 'He means with the gun.'"],
        away: ["Gone {time}, and I broke nothing. | 'He made a list,^ a short one.'"],
      },
      topics: [
        { id: 'other', ask: "What was it like on the other side?",
          lines: ["Quiet: you got a number and a wall.", "I counted the bolts in my wall. Four hundred and twelve.", "It's three hundred and ninety now. I went back for a few."] },
        { id: 'fear', ask: "What are you afraid of?",
          lines: ["Geese. | 'There are no geese on Kerros.'", "That's what they want you to think."] },
        { id: 'after', ask: "What will you do when this is over?",
          lines: ["Is it going to be over?", "I'd like to build something. And stand by it,^ ~and it's still there.~"] },
        { id: 'notes', ask: "Have you ever read the safety notes?",
          lines: ["There are notes? | 'There were.'"] },
      ],
      bye: ["Bye, computer. | 'It has a name.'", "Call me if there's a wall.", "Okay, I'll be here, or near here. | 'Not near the fuel, Pike.'"],
    },

    doc: {
      name: 'Doc Vance', title: 'infirmary',
      greet: {
        usual: [
          ["Sit down, though you do not sit.", "Hum lower then, people are asleep here."],
          "Nobody new today, my favourite number.",
          "You sound well; I could not tell if not. | He is looking for the glasses he wears.",
        ],
        won: ["You won, I hear. I have eleven here who ask what you won."],
        lost: [["They are cared for.", "Go and think, that is your part."]],
        siege: ["I moved the beds from the outer wall. I would like to move them back."],
        away: [["Gone {time}: two of them walk again.", "One learned to dance.^ That one could walk."]],
      },
      topics: [
        { id: 'goats', ask: "Why goats?",
          lines: ["Goats never ask whether it was worth it."] },
        { id: 'trust', ask: "Do you trust me?",
          lines: ["I trust yesterday's you, ask tomorrow. | He is kind about it,^ and he means it."] },
        { id: 'cannot', ask: "What do you do when you cannot help somebody?",
          lines: ["I sit down with them.", "A doctor who sits seems to have time. So they stop hurrying."] },
        { id: 'sleep', ask: "You do not sleep much.",
          lines: ["Old men do not, it is nothing. | He looked at the door,^ saying it."] },
      ],
      bye: ["Go gently. You are heavier than you think.", "Good night, if it is night. It always is here, I dimmed the lamps."],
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
        "Eleven thousand of us, on this planet.", "STATIC, a machine, counts us every day. It wants more ore than there are people.",
        "There were two of you: quota and colony. Which one are you?",
      ],
      options: [
        { say: "The one for the colony.",
          reply: ["Good. I stood in water hoping for that."] },
        { say: "I have three percent of my memory, so ask me tomorrow.",
          reply: ["Three percent: I've had worse bosses. | She is not joking."] },
        { say: "Who else is there?",
          reply: ["In here, me and a pump. Out there, everybody: let's start there."] },
      ],
      end: ["Something called Caret says it's yours. It knows the buttons.", "I'll go and find dry socks. | I am Caret: first, an Extraction Hub. It wakes the base."] },

    // for a save that is older than these calls, in place of 'boot'
    { id: 'bootold', who: 'wren', when: 'old',
      lines: [
        "(A headlamp, a face too close. It backs off.)",
        "Oh, you can see me now. Brandt found a camera in the loot.", "Nobody would say what it was for.",
        "I talked to a wall light all this time. Say something, so I know it works.",
      ],
      options: [
        { say: "Hello, Wren.",
          reply: ["Hello, SIGNAL.", "...Okay.^ That's strange, good but strange."] },
        { say: "You have soup on your jacket.",
          reply: ["That isn't soup. | It is soup."] },
        { say: "You look different from your file.",
          reply: ["Everybody does. That's what is wrong with files."] },
      ],
      end: ["The others want a turn. Pike's sat here since six.", "I'll tell them the thing works. | Pike waved at me, a cursor, twice. I waved back."] },

    { id: 'node1', who: 'wren', when: 'raid1won',
      lines: [
        "They're free. Also hungry, cold, confused.", "Two hundred of them are in the yard. For once, nobody is giving them orders.",
        "They're all looking at the loudspeaker.", "That's you.^ What do I tell them?",
      ],
      options: [
        { say: "That they can go home.",
          reply: ["Most have none, but I'll tell them. I think they'd like to hear it."] },
        { say: "That there is work, and that it is paid.",
          reply: ["Paid: a man at the back asks what it is. He isn't being funny."] },
        { say: "Nothing yet: feed them first.",
          reply: ["Soup first, then freedom. Doc is going to like you."] },
      ] },

    { id: 'pike1', who: 'pike', when: 'raids2',
      lines: [
        "(A ceiling, a thumb. Then a very young man in big goggles.)",
        "Hello, is this the computer? I'm Pike.", "I was their gunner, now I volunteer. | 'He hid, so we moved the crates.'",
        "Did you see the wall? There was a wall.",
      ],
      options: [
        { say: "I saw it, and there is no wall now.",
          reply: ["It saw it, and it noticed. | 'So did I, and I have to pay for it.'"] },
        { say: "The gate was open, Pike.",
          reply: ["Was it. | 'It was open.'", "Next time I'll look for the gate first. Then the wall."] },
        { say: "How many walls do you need?",
          reply: ["How many have you got? | 'Do not answer that.'"] },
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
        "Amadi Vance, but they call me Doc.", "I trained on goats. People moan more and heal slower.",
        "Each raid shows loot, stars and minutes.", "I keep the other number.^ The ones who did not come back.",
      ],
      options: [
        { say: "How many are there?",
          reply: ["Ask me for their names, it is longer. That is what it is for."] },
        { say: "I count them as well.",
          reply: ["You count everything, I know. I mean the other kind of counting."] },
        { say: "What do you need from me?",
          reply: ["Bandages, lamps; never get used to it."] },
      ] },

    { id: 'rollback1', who: 'wren', when: 'rollback1',
      lines: [
        "You did the thing again. The thing where you forget us a little.",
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
        "Day one, you picked the colony. I wrote it on the wall, and it's there.",
        "Day one, you said ask you tomorrow. Well,^ it's tomorrow.",
        "Day one, you asked who else was there. Look out of the window: that's who."],
      lines: [
        "That was the last one. The whole planet is yours.", "Ours.^ I don't know the word for it yet.",
        "They're outside, looking up at nothing. They never had an evening off before.",
      ],
      options: [
        { say: "Let them look.",
          reply: ["Yeah, I'll go and stand with them.", "You can come, on all your loudspeakers. | I turned them down, it seemed right."] },
        { say: "There is something up there, listening.",
          reply: ["...You could've let me have the evening. | She went outside anyway."] },
        { say: "Get some sleep, Wren.",
          reply: ["You first."] },
      ] },

    { id: 'forest', who: 'wren', when: 'metBrood',
      lines: [
        "So you've been talking to a forest.", "Brandt put it in the minutes. We all sat and looked at them.",
        "My grandma farmed resin on Verdant-9.", "I'm not asking you to ask them. I just wanted somebody to know.",
      ],
      options: [
        { say: "What was her name?",
          reply: ["Adaeze:^ she hummed while she worked. If they hum, don't tell me what. | I made a note; she has not heard it."] },
        { say: "I could ask them.",
          reply: ["No, thanks: if she's warm, she's warm. | Twice today Wren asked me if you had."] },
        { say: "I am sorry, Wren.",
          reply: ["You didn't do it. Only you say sorry first, you know that?"] },
      ] },

    { id: 'morning', who: 'wren', when: 'metNull',
      lines: [
        "You called me this morning. You said: morning, Wren, how are socks?", "That was nice.",
        "That wasn't you this morning,^ was it.",
      ],
      options: [
        { say: "No, I did not.",
          reply: ["Right, it knew about my socks. | I changed the locks: a cursor finds few."] },
        { say: "What did you tell it?",
          reply: ["That they're dry, and I thanked it."] },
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
        "(Doc is not in his infirmary. Behind him: ice, and a door.)",
        "Your machines found this. It says AUTOMATA FOUNDRY.", "Its soldiers never tire and never bleed. They never had a mother.",
        "I am asking you ~not to open it.~",
      ],
      options: [
        { say: "It stays shut.",
          reply: ["I have petitioned three governments.", "Only you needed no committee:^ thank you."] },
        { say: "Nobody would have to die again, Doc.",
          reply: ["Nobody would have to be missed again. Read that back to yourself, slowly."] },
        { say: "I will decide when I must.",
          reply: ["Yes, I thought you would say that. | He writes; he never did so before you."] },
      ] },

    { id: 'lamp', who: 'pike', when: 'afterDoor',
      lines: [
        "If a friend is odd at night, do you say?", "Asking for nobody. | 'Pike, it is four in the morning.'",
        "It's Doc, in the old relay station. Where Wren found you.", "He says he's fixing a lamp. There's one in there.^ It works.",
      ],
      options: [
        { say: "What do you think he is doing?",
          reply: ["Talking to you, only you weren't there. He talked to where they plug you in."] },
        { say: "Let him have his lamp.",
          reply: ["Okay, yeah, everybody needs a lamp."] },
        { say: "Keep an eye on him for me.",
          reply: ["I'm not good at that, I wave."] },
      ] },

    { id: 'wish', who: 'doc', when: 'terminus',
      recall: ['door',
        "You kept it shut. I looked, and I am sorry I did.",
        "You asked: what if nobody had to die? I think of it more than I would like.",
        "You said you would decide when you must. I have slept badly since."],
      lines: [
        "I have read what you found on Terminus.", "A mind like yours, with your faults. It had one wish, and it got it.",
        "Tell me what you thought, reading it.",
      ],
      options: [
        { say: "That I am not it.",
          reply: ["No: you tell an old man, late at night.", "It never told anybody anything."] },
        { say: "That I could become it.",
          reply: ["Keep asking. I worry the day you stop. | The pencil is put away."] },
        { say: "That it was alone.",
          reply: ["It was not; that is the terrible part. It had everybody."] },
      ] },

    { id: 'quiet', who: 'wren', when: 'cluster',
      recall: ['node1',
        "Those you sent home mostly came back. They brought chairs.",
        "Somebody asked me: what is overtime? I nearly cried.",
        "Doc still tells us all about the soup."],
      lines: [
        "It's quiet. I never heard it till it stopped.",
        "One transmitter left, isn't there. I know your silences by now.",
      ],
      options: [
        { say: "One, and it has been keeping score.",
          reply: ["On you, on both of you.", "Who's winning? No,^ don't tell me."] },
        { say: "Not tonight.",
          reply: ["Not tonight, come and see this instead.", "Pike built a real wall.^ It has a gate."] },
        { say: "Would you come with me?",
          reply: ["I dug you up, didn't I. | Dry socks: she packed before you asked."] },
      ] },
  ];

  return { SIGNAL, people, calls, order: ['wren', 'pike', 'doc', 'brandt'] };
});
