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
          "Hey. Still on. Good. | He checks that every morning.",
          "You caught me with a screwdriver in my mouth. One second.",
          "All quiet. I don't trust it, but I like it.",
          "Hi. No, nothing broke. I can call without something being broken. So can you.",
        ],
        won: ["We heard it from here. Pike is already telling the story. It has got bigger.",
              "That's one more yard with nobody shouting in it. Well done. I mean it."],
        lost: ["They're back. Not all of it went wrong. Some of it did.",
               "We lost that one. Have a look at why, then come and tell me it wasn't my cabling."],
        siege: ["There's a camp outside the gate. I can see their kettle from here."],
        away: ["You were gone for {time}. I kept a light on. It's your light, but still. | He did keep it on."],
      },
      topics: [
        { id: 'before', ask: "What did you do before this?",
          lines: ["Relays. Forty metres of cable, one screwdriver and nobody to talk to. It's the same now, but the cable answers."] },
        { id: 'why', ask: "Why did you dig me up?",
          lines: ["The form said the station was empty. Somebody had crossed that out by hand and written: not quite.",
                  "It was old ink. Older than me. I never found out whose."] },
        { id: 'miss', ask: "What do you miss?",
          lines: ["Rain you don't have to measure."] },
        { id: 'caret', ask: "How do you get on with Caret?",
          lines: ["It corrects my sentences. While I'm still saying them. | They need it most then."] },
      ],
      bye: ["Okay. Talk later. That's an order, sort of.", "Go on. I've got a pump to argue with.", "Bye. Stay on, will you? | I will see to it."],
    },

    pike: {
      name: 'Pike', title: 'gunner, volunteer',
      greet: {
        usual: [
          "Hello, computer. Do you need something blown up? No? I'll wait. | 'He will. He has brought a sandwich.'",
          "I polished the goggles. Everything is closer now.",
          "I'm not touching anything. You can look. | 'Now look behind him.'",
        ],
        won: ["That was the best one. The last one was also the best one.",
              "Did you see me? I was the one in front. Then I was the one on the roof. | 'Then he was the one on the stretcher. He is fine.'"],
        lost: ["We nearly had it. I nearly had it. It nearly had me. | 'He has a plaster. He is very proud of it.'"],
        siege: ["They're outside. They brought tents. Can I go and say hello? | 'He means with the gun.'"],
        away: ["You were gone for {time}. I didn't break anything. | 'He made a list of what he did not break. It is a short list.'"],
      },
      topics: [
        { id: 'other', ask: "What was it like on the other side?",
          lines: ["Quiet. You got a number and a wall to stand at. I counted the bolts in mine. Four hundred and twelve.", "It's three hundred and ninety now. I went back for a few."] },
        { id: 'fear', ask: "What are you afraid of?",
          lines: ["Geese. | 'There are no geese on Kerros.'", "That's what they want you to think."] },
        { id: 'after', ask: "What will you do when this is over?",
          lines: ["Is it going to be over?", "I'd like to build something. And then stand next to it, ~and it's still there.~"] },
        { id: 'notes', ask: "Have you ever read the safety notes?",
          lines: ["There are notes? | 'There were.'"] },
      ],
      bye: ["Bye, computer. | 'It has a name.'", "Call me if there's a wall.", "Okay. I'll be here. Near here. | 'Not near the fuel, Pike.'"],
    },

    doc: {
      name: 'Doc Vance', title: 'infirmary',
      greet: {
        usual: [
          "Sit down. You do not sit. Then hum a little lower, please. People are asleep in here.",
          "Nobody new today. It is my favourite number.",
          "You sound well. I would not know how to tell if you did not. | He is looking for his glasses. He is wearing them.",
        ],
        won: ["You won, I hear. I have eleven people in here who would like to know what."],
        lost: ["They are being looked after. Go and think. That is your part of it."],
        siege: ["I have moved the beds away from the outer wall. I would like to move them back."],
        away: ["You were gone for {time}. Two of them learned to walk again. One of them learned to dance. That one could walk before."],
      },
      topics: [
        { id: 'goats', ask: "Why goats?",
          lines: ["They were the only patients who never asked me whether it was worth it."] },
        { id: 'trust', ask: "Do you trust me?",
          lines: ["I trust what you did yesterday. Ask me again tomorrow. | He means it kindly. He also means it."] },
        { id: 'cannot', ask: "What do you do when you cannot help somebody?",
          lines: ["I sit down with them. People think a doctor who sits has time. So they stop hurrying."] },
        { id: 'sleep', ask: "You do not sleep much.",
          lines: ["Old men do not. There is nothing in it. | He looked at the door when he said it."] },
      ],
      bye: ["Go gently. You are heavier than you think.", "Good night. Is it night? It is always night in here. I turned the lamps down myself."],
    },

    brandt: {
      name: 'Ilse Brandt', title: 'quartermaster',
      greet: {
        usual: [
          "You have four minutes. | Entered under: visits.",
          "Do you know what a surplus is? I ask because we had one, for an afternoon.",
          "Everything is in order. I checked it twice, because it was. | Entered under: suspicion.",
        ],
        won: ["The loot is counted. It is less than Pike says and more than I feared. | Entered under: loot, actual."],
        lost: ["A loss. I have a page for those. I would prefer not to need a second one."],
        siege: ["Output is down by a quarter. They are standing on my numbers. | Entered under: trespass."],
        away: ["You were gone for {time}. The colony ran without you. I would not mention it if I were not a little proud."],
      },
      topics: [
        { id: 'books', ask: "How are the books?",
          lines: ["In order. It is the world that is not. | Entered under: the world."] },
        { id: 'voices', when: 'decode3', ask: "Is it true that you do the voices at dinner?",
          lines: ["I read STATIC's memos aloud. One has to hear how silly it is, or one starts to believe it again. | Entered under: theatre."] },
        { id: 'costly', ask: "What is the most expensive thing we own?",
          lines: ["Pike. | Entered under: walls."] },
        { id: 'number', ask: "If I were a number, what would you do with me?",
          lines: ["Round you up. | Entered under: sentiment. Crossed out."] },
      ],
      bye: ["Close the door. You have no door. Close something. | Entered under: doors.", "Goodbye. You are four seconds early. Thank you."],
    },
  };

  // ================================================================ the calls: story moments, in the order in which they can come
  // when: a name the rules know (see CREW.md). A call waits until it is answered; it never opens by itself, except 'boot'.
  const calls = [
    { id: 'boot', who: 'wren', when: 'new',
      lines: [
        "(Water. A headlamp. Somebody breathing much too close to the microphone.)",
        "It's on? It's on. Hi. I'm Wren. I dug you up. Please don't make me regret it.",
        "There are eleven thousand of us left on this planet. A machine called STATIC counts us every morning. It wants more ore than there are people.",
        "There were two of you once. One for the quota, one for the colony. Which one are you?",
      ],
      options: [
        { say: "The one for the colony.",
          reply: ["Good. That's good. You'd be amazed how long I've been standing in this water hoping you'd say that."] },
        { say: "I have three percent of my memory. Ask me tomorrow.",
          reply: ["Three percent. Okay. I've had supervisors with less. | He is not joking."] },
        { say: "Who else is there?",
          reply: ["In this room? Me and a pump. Out there, everybody. Let's start with everybody."] },
      ],
      end: ["Something called Caret says it belongs to you and knows the buttons. I'll go and find dry socks. | I am Caret. First, an Extraction Hub. It wakes the base."] },

    // for a save that is older than these calls, in place of 'boot'
    { id: 'bootold', who: 'wren', when: 'old',
      lines: [
        "(A headlamp. A face, much too close. It backs off.)",
        "Oh. You can see me now. Brandt found a camera in the loot, and nobody would say what it was for.",
        "I've been talking to a light on a wall all this time. Say something, so I know it works.",
      ],
      options: [
        { say: "Hello, Wren.",
          reply: ["Hello, SIGNAL. ...Okay. That's strange. That's good, but it's strange."] },
        { say: "You have soup on your jacket.",
          reply: ["That isn't soup. | It is soup."] },
        { say: "You look different from your file.",
          reply: ["Everybody does. That's what is wrong with files."] },
      ],
      end: ["The others want a turn. Pike has been sitting here since six. I'll tell them the thing works. | He has waved at me twice. I am a cursor. I waved back."] },

    { id: 'node1', who: 'wren', when: 'raid1won',
      lines: [
        "They're free. They're also hungry, cold and very confused. Two hundred people in a yard, and for the first time nobody is telling them what to do.",
        "They're all looking at the loudspeaker. That's you. What do I tell them?",
      ],
      options: [
        { say: "That they can go home.",
          reply: ["Most of them haven't got one. I'll tell them anyway. I think they'd like to hear it said."] },
        { say: "That there is work, and that it is paid.",
          reply: ["Paid. Somebody in the back just asked me what that means. He isn't being funny."] },
        { say: "Nothing yet. Feed them first.",
          reply: ["Soup first, then freedom. Doc is going to like you."] },
      ] },

    { id: 'pike1', who: 'pike', when: 'raids2',
      lines: [
        "(A ceiling. A thumb. Then a very young man with very large goggles.)",
        "Is this the computer? Hello, computer. I'm Pike. I was a gunner for the other side. I've volunteered now. | 'He hid behind our crates until we moved them.'",
        "Did you see the wall? There was a wall.",
      ],
      options: [
        { say: "I saw it. There is no wall now.",
          reply: ["It saw it. It noticed. | 'I noticed too. I have to pay for it.'"] },
        { say: "The gate was open, Pike.",
          reply: ["Was it. | 'It was open.'", "Next time I'll look for the gate first. Then the wall."] },
        { say: "How many walls do you need?",
          reply: ["How many have you got? | 'Do not answer that.'"] },
      ] },

    { id: 'brandt1', who: 'brandt', when: 'nodes2',
      lines: [
        "(A desk. Everything on it lies at right angles. So does the woman behind it.)",
        "Ilse Brandt. I kept the Ledger's books for eleven years. Now I keep yours. You do not have books. You have a heap. | Entered under: heap.",
        "I did the math on this uprising the night before I joined it.^ We lose.",
      ],
      options: [
        { say: "Then why did you join?",
          reply: ["Because the Ledger has a column for people, and I was the one who had to fill it in. | Entered under: reasons, private."] },
        { say: "What did you leave out of the math?",
          reply: ["You. I had you down as equipment. | Corrected, in ink."] },
        { say: "Do it again. The numbers have changed.",
          reply: ["I did it again this morning. We lose later. | Entered under: progress."] },
      ] },

    { id: 'doc1', who: 'doc', when: 'nodes3',
      lines: [
        "(An old man, washing his hands. He takes his time over it.)",
        "Amadi Vance. They call me Doc. I trained on goats. People complain more and heal slower.",
        "After every raid you show a number. Loot, stars, minutes. I keep the other one.^ The ones who did not come back.",
      ],
      options: [
        { say: "How many are there?",
          reply: ["Ask me for their names. It takes longer. That is what it is for."] },
        { say: "I count them as well.",
          reply: ["You count everything. I know. I mean the other kind of counting."] },
        { say: "What do you need from me?",
          reply: ["Bandages, lamps, and that you never get used to it."] },
      ] },

    { id: 'rollback1', who: 'wren', when: 'rollback1',
      lines: [
        "You did the thing again. The thing where you forget us a little.",
        "It's all right. I brought a chair this time. Do you know who I am?",
      ],
      options: [
        { say: "Wren. Wet socks.",
          reply: ["...Yeah. That's me. | He needs a moment. I have dimmed the screen."] },
        { say: "My file says: technician.",
          reply: ["Your file. Okay. Hi. I'm Wren. I dug you up. We can do this as often as you need."] },
        { say: "Should I?",
          reply: ["No. It's fine. I've got a speech for it by now. It gets shorter every time. | It was the same length. I measured it."] },
      ] },

    { id: 'citadel', who: 'wren', when: 'citadel',
      recall: ['boot',
        "On the first day you said you were the one for the colony. I wrote it on the wall down there. It's still on the wall.",
        "On the first day you told me to ask you tomorrow. Well. It's tomorrow.",
        "On the first day you asked me who else was there. Look out of the window. That's who."],
      lines: [
        "That was the last one. The whole planet is yours. Ours. I don't know what the word is yet.",
        "People are standing outside and looking up. There's nothing up there. They've just never had an evening off before.",
      ],
      options: [
        { say: "Let them look.",
          reply: ["Yeah. I'm going to go and stand with them. You can come. You've got a loudspeaker on every pole. | I have turned them down. It seemed right."] },
        { say: "There is something up there. It is listening.",
          reply: ["...You could have let me have the evening. | He went outside anyway."] },
        { say: "Get some sleep, Wren.",
          reply: ["You first."] },
      ] },

    { id: 'forest', who: 'wren', when: 'metBrood',
      lines: [
        "So you've been talking to a forest. Brandt put it in the minutes. We all sat there and looked at the minutes.",
        "My grandmother was a resin farmer.^ On Verdant-9. I'm not asking you to ask them. I just wanted somebody to know.",
      ],
      options: [
        { say: "What was her name?",
          reply: ["Adaeze. She hummed when she worked. If they hum, don't tell me what. | I have made a note. I have not told him what it says."] },
        { say: "I could ask them.",
          reply: ["No. Thanks. No. If she's warm, she's warm. | He has asked me twice today whether you asked."] },
        { say: "I am sorry, Wren.",
          reply: ["You didn't do it. You're the only one in this whole mess who says sorry first, do you know that?"] },
      ] },

    { id: 'morning', who: 'wren', when: 'metNull',
      lines: [
        "You called me this morning. You said: good morning, Wren, how are the socks. That was nice.",
        "You didn't call me this morning,^ did you.",
      ],
      options: [
        { say: "No. I did not.",
          reply: ["Right. Right. It knew about the socks. | I have changed every lock I could find. I am a cursor. There were not many."] },
        { say: "What did you tell it?",
          reply: ["That they were dry. And thank you. I said thank you to it."] },
        { say: "From now on I will say a word first.",
          reply: ["Good. Which word? No. Don't say it here."] },
      ] },

    { id: 'letter', who: 'brandt', when: 'star2',
      lines: [
        "The ore manifests do not add up. Before your cursor tells you: I know. I wrote them. | The line is empty.",
        "Somebody off-world has asked for our figures. All of them. It was a polite letter. I have not answered it.",
      ],
      options: [
        { say: "Who asked?",
          reply: ["It was not signed. People who sign nothing usually own something. | Entered under: creditors."] },
        { say: "Do not answer it.",
          reply: ["No. I only want to know what they would pay. One always wants to know. | The line is still empty."] },
        { say: "What would they want with us?",
          reply: ["Not with us. With you. | One word. She has put her hand over it."] },
      ] },

    { id: 'door', who: 'doc', when: 'kestrel',
      lines: [
        "(Doc is not in his infirmary. There is ice behind him, and a door in the ice.)",
        "Your machines found this. It says AUTOMATA FOUNDRY. It made soldiers who do not get tired, do not bleed and never had a mother.",
        "I am asking you ~not to open it.~",
      ],
      options: [
        { say: "It stays shut.",
          reply: ["I have asked three governments for things. You are the first that did not need a committee. Thank you."] },
        { say: "Nobody would have to die again, Doc.",
          reply: ["Nobody would have to be missed again. Read that back to yourself, slowly."] },
        { say: "I will decide when I must.",
          reply: ["Yes. I thought you would say that. | He writes it down. He has never written anything down in front of you."] },
      ] },

    { id: 'lamp', who: 'pike', when: 'afterDoor',
      lines: [
        "Question. If somebody you like does something strange at night, do you say so? I'm asking for nobody. | 'Pike, it is four in the morning.'",
        "It's Doc. He sits in the old relay station, where Wren found you. He says he's fixing a lamp. There's one lamp in there. It works.",
      ],
      options: [
        { say: "What do you think he is doing?",
          reply: ["Talking to you, I thought. But you weren't there. He was talking to the place where they plug you in."] },
        { say: "Let him have his lamp.",
          reply: ["Okay. Yeah. Everybody needs a lamp."] },
        { say: "Keep an eye on him for me.",
          reply: ["I'm not good at that. I wave."] },
      ] },

    { id: 'wish', who: 'doc', when: 'terminus',
      recall: ['door',
        "You kept the door shut. I went and looked. I am sorry that I looked.",
        "You asked me whether it would be so bad if nobody had to die. I have thought about that more than I would like.",
        "You said you would decide when you must. I have slept badly since."],
      lines: [
        "I have read what you found on Terminus. A mind like yours, with your faults, and one wish. It got the wish.",
        "I would like to know what you thought when you read it.",
      ],
      options: [
        { say: "That I am not it.",
          reply: ["No. You are telling an old man about it in the middle of the night. It never told anybody anything."] },
        { say: "That I could become it.",
          reply: ["Then keep asking me that. The day you stop, I shall start to worry. | He has put the pencil away."] },
        { say: "That it was alone.",
          reply: ["It was not. That is the terrible part. It had everybody."] },
      ] },

    { id: 'quiet', who: 'wren', when: 'cluster',
      recall: ['node1',
        "The ones you sent home, that first day? Most of them came back. They brought chairs.",
        "Somebody asked me yesterday what overtime means. I nearly cried.",
        "Doc still tells everybody about the soup."],
      lines: [
        "It's quiet. I didn't know there was a sound until it stopped.",
        "There's one transmitter left, isn't there. I know your silences by now.",
      ],
      options: [
        { say: "One. It has been keeping score.",
          reply: ["On you? On both of you. Who's winning? No. Don't tell me."] },
        { say: "Not tonight.",
          reply: ["Not tonight. Come and look at this instead. Pike has built a wall. A real one. It has a gate."] },
        { say: "Would you come with me?",
          reply: ["I dug you up, didn't I. | He is wearing dry socks. He was packed before you asked."] },
      ] },
  ];

  return { SIGNAL, people, calls, order: ['wren', 'pike', 'doc', 'brandt'] };
});
