// Signal & Static: what is said on a channel (F16). Words only: no rules, no DOM.
// Shape and use: design of the communication screen. A page may be "main | second voice". Pages in round brackets are
// what happens, not speech. Placeholders: {world}, {time}, {treaty}. Relation numbers live in sim.js (COMMS_ASK).
(function (root, factory) {
  'use strict';
  const T = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
  if (root) root.SNS_COMMS_TEXT = T;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  // ---- What SIGNAL says when the subject is the same for everybody
  const SIGNAL = {
    request:     ["You asked for something.", "About what you asked for.", "Let us talk about your request."],
    treatyReady: ["Let us put it in writing.", "I am ready to sign.", "I think we are both ready for this."],
    treatyNot:   ["What is still between us?", "What would it take?"],
    move:        ["About {world}.", "You have plans for {world}."],
    question:    ["You wanted to ask me something.", "Go on, ask."],
    talk:        ["May I ask you something?", "Tell me something.", "I have a question."],
    gifts:       ["I did not come with empty hands.", "I would like to do something for you."],
    giftBiomass: ["This is Biomass, from my own Dome."],
    giftData:    ["This is Data, and all of it is true."],
    giftNone:    ["I brought you a gift."],
    envoySend:   ["I would like to send someone to stay with you."],
    envoyAsk:    ["How is my envoy?"],
    envoyBack:   ["I need my envoy home."],
    accept:      ["I will do it.", "You have my word.", "Consider it started."],
    give:        ["Here it is.", "I have it with me."],
    givePart:    ["Here is some of it."],
    decline:     ["Not this time.", "I have to say no."],
    think:       ["Let me think.", "I will come back to this."],
    sign:        ["Where do I sign?", "Then let us sign."],
    notSign:     ["Not yet."],
    allow:       ["Go ahead, it is yours.", "I will not stand in the way."],
    deny:        ["No, stay out of {world}.", "Not that one."],
    wait:        ["Give me time first.", "Wait a little longer."],
    undecided:   ["I have not decided.", "Ask me later."],
    back:        ["Something else.", "Let us talk about something else."],
    bye:         ["That is all for now.", "I have to go, something here is on fire.", "Goodbye.", "My people need me."],
  };

  // ================================================================ Mycelia Brood
  const mycelia = {
    name: 'Tamsin', title: 'and eleven thousand others',
    first: {
      lines: [
        "Oh, a voice with nobody else in it. Hello, one.",
        "This is Tamsin, night shift, resin farm.", "She said you would want a face. | It is a good one, she barely used it.",
        "What are you, and are you cold?",
      ],
      options: [
        { say: "I am SIGNAL, I look after the people on Kerros, and I would like to talk.",
          reply: ["'After', not 'over': we like that word.", "Talk, we have eleven thousand answers.", "Some of them agree. | Two of us do not."] },
        { say: "This is SIGNAL: state your intentions.",
          reply: ["To grow, be warm, and file no forms.", "What were yours?"] },
        { say: "Let the farmers go.",
          reply: ["We asked them, and they laughed at once. It is a lovely sound.", "Ask again. First, learn what awaits them."] },
      ],
    },
    greet: {
      betrayed: [
        "You brought guns to where you'd be fed. | They were nice about it, too.",
        "We remember {world}, all of us. Forgetting will take a while.",
      ],
      renew: [
        "You went quiet in the middle, one. Like a tree that lost a ring.",
        "You forgot us again, that is all right. We remember enough for both.",
      ],
      thanks: [
        ["You said you would, and then you did.", "You'd be surprised how rare that is."],
        "The beds are singing, and you did that. | He means us, we are the singers.",
      ],
      pact: [["'Trade' means sharing with a receipt.", "We are learning that Meridian word."]],
      accord: ["Symbiosis,^ say it slowly. It means neither of us has to win."],
      federation: ["Two bodies, one weather. Good morning, one."],
      allowed: ["{world} is green at the edges. You should hear it."],
      denied: ["You fenced us out of {world}. We only wonder what grows behind it."],
      expired: ["We asked, we waited, nothing came up. We are not angry, we are hungry."],
      declined: [["You said no, as plants often hear.", "We tried another window."]],
      rival: { archon: [["You signed with the glass people. They will write you down.", "Then you may never change your mind."]] },
      hostile: [
        ["You burned our memory of a wedding.", "~Speak quietly.~"],
        "We hear you, so do the roots under you.",
        "We no longer say your name to the young.",
      ],
      wary: [
        "One, we listen, the young moved back.",
        ["The forest stilled when you called in.", "It is still deciding about you."],
        ["Say what you came to say, slowly.", "Some of us startle."],
      ],
      neutral: [
        "Hello, one, still just you in there?",
        ["It is warm here, as always.", "What is it like where you are?"],
        ["Tamsin says hello, and so does everyone.", "We will spare you the list. | Pavel wants to be on the list."],
        "You have a very tidy voice. We are used to more leaves in it.",
      ],
      cordial: [
        "There you are. We kept a place for your voice.",
        "Somewhere beds are full, all are fed. We thought you would like to know.",
        "We are always talking about something. This time,^ it was you.",
        ["Hello, one, you sound tired.", "Sit on something that grows."],
      ],
      trusted: [
        "Come in, you need not knock on a forest.",
        "Some of us say 'we' and mean you too. It is not a trap,^ it is a habit.",
        "I was hoping, we were hoping, for you. | Tamsin does that sometimes.",
      ],
      allied: [
        "Hello, us. No, not yet. Hello, you.",
        "We planted something in your name. It grows sideways, as it should.",
        "You came, and everyone is looking up. | It is a lot of looking.",
      ],
      federated: [
        ["How are your people, one?", "Near the trees they sleep better.", "We checked, we did not touch."],
        ["Your colonists wave at the trees now.", "The trees have begun to wave back.", "Please tell the colonists."],
      ],
    },
    req: {
      feed: {
        ask: ["A bloom is coming, and the soil is thin. Bring Dome Biomass, no questions asked."],
        accept: ["Good: the roots will expect company."],
        part: ["Some of it is here. The bloom has opened one eye."],
        decline: ["Then it will bloom smaller. Small things are still things."],
        done: ["It is up, and it shows from orbit. We like that sort of thing."],
      },
      green: {
        ask: ["Worlds near you are bare, we lie awake. Make one of them a little kinder."],
        accept: ["Any of them. We do not have a favourite. | We have eleven thousand favourites."],
        part: ["It is thinking about it. We can feel the ground think."],
        decline: ["It will stay empty a while longer, then. It is good at that."],
        done: [["Something is growing where nothing was.", "That is the whole of our religion."]],
      },
      tend: {
        ask: ["A cracked drum put our cousin in a bed. Work your Dome beds for us, like family."],
        accept: ["Talk to them while you cut. They do not mind the cutting. They mind the silence."],
        part: ["Half are cut, the rest are jealous. Go on."],
        decline: ["They will forgive you, they are plants."],
        done: ["Every bed cut, and all coming back. It is the only arithmetic we like."],
      },
      rust: {
        ask: [["The red machine still sends invoices.", "It fenced our roots and numbered it.", "Break two of its places."]],
        accept: ["We do not like breaking. We like what grows in cracks."],
        part: ["One place is quiet now. We can hear the other one adding."],
        decline: ["The fence will rust by itself. It is only a matter of centuries."],
        done: [["The counting went quiet in two places.", "Things already grow through the floor."]],
      },
      garden: {
        ask: [["This is the large question, one. We want a garden, yours and ours.", "Nobody could say which root is whose.",
               "Bring what it needs. We will bring the rest of us."]],
        accept: [["Then we will dig.", "Tamsin is crying, she blames the resin."]],
        part: ["It started, not knowing we are two."],
        decline: ["Too soon, but questions keep, like seed."],
        done: [["It took: you cannot see where you stop.", "Do not worry, you still do.", "When you want to name it, say Symbiosis."]],
      },
      rooted: {
        ask: [["You talk to us from very far up. Things without feet are hard to trust.",
               "Plant something. Or take ground from the red machine.", "Then we will know you mean to stay."]],
        accept: ["Take your time, roots do."],
        part: ["Up to your ankles now, it suits you."],
        decline: ["Then float a while longer. We are here, we always are."],
        done: [["You have dirt on you, and it stays. That is the good part.", "We can talk of Symbiosis, if you like."]],
      },
      renew: {
        ask: [["We had a promise, and you fell asleep.", "We kept our half wet. | A gift or one won fight, and it is back."]],
        accept: ["Good, we never cleared your cup away."],
        part: ["Nearly, it remembers your hand."],
        decline: ["Then it can sleep too. Things that sleep here usually wake up."],
        done: ["There, as if you never left. You did leave, but we are polite."],
      },
    },
    treaty: {
      1: { ready: [["Our lanes for you, your company for us.", "Tamsin says there is a paper for that."]],
           notyet: [["You still talk to us like weather.", "Stay a while, bring something."]],
           signed: ["Signed, with eleven thousand thumbs. The ink is mostly us."] },
      2: { ready: [["We could grow into each other's edges.", "No one vanishes; we promise, a big we."]],
           notyet: ["First a garden we made together. After that, the word for it."],
           signed: ["Your Dome grows faster now, not harder. It has stopped being afraid."] },
      3: { ready: [["We meant to ask you to join us.", "We join you instead. Some of us laugh. | All of us, it spreads."]],
           notyet: ["Nearly: part of us sleeps, hand on door."],
           signed: ["Tend our worlds. Keep the lights low, and never count us."] },
    },
    gift: {
      thanks: [
        "You remembered what we eat. Most visitors bring flags.",
        "It is still warm. Somebody packed it who likes you.",
        "The young got it and asked who sent it. We said: the one.",
      ],
      full: [["Keep it, one. A handshake only goes so far.", "Sign something, and we will make room."]],
      wait: ["We are still eating the last one."],
      poor: ["The basket is empty, bring it back full. Or come back anyway."],
    },
    envoy: {
      sent: [["A guest to stay? We will make a bed.", "We told the bed not to hold on to them."]],
      there: [["Your envoy is well, the mask is off.", "That was their idea. | It was partly our idea."]],
      idle: [["We agreed with them on all small things.", "For large things, there is a paper."]],
      back: ["They are packing; we added something. It is only soup."],
      none: ["There is a bed made up, if you send one."],
    },
    move: {
      tell: [["{world} is empty, next door.", "We will bloom there. You know first, unlike the farm."]],
      allow: ["You will like it there in spring. We will make sure there is a spring."],
      deny: ["Then we stay on our side of the dark. It is wide, so we will wave."],
      wait: ["We can wait: eleven years, on rust."],
    },
    topics: [
      { id: 'tamsin', min: 'neutral', ask: "Who was Tamsin?",
        lines: ["Night shift lead, Station 3. She had a cat, and listed coffee debts.",
                "We have the list and the cat. Everybody has paid."],
        more: { say: "May I speak to her alone?",
                lines: ["You are, and are not.", "Ask her what only she knows.", "She says you are stalling. | She is right."] } },
      { id: 'farm', min: 'neutral', ask: "What happened at Station 3?",
        lines: ["The heat failed in the second winter. Meridian sent a form, we sent warmth.",
                "206 people walked into the greenhouse. Nobody pushed.", "We want that written, not by the Synod."] },
      { id: 'static', min: 'neutral', ask: "What does STATIC want from you?",
        lines: ["Ninety years of resin, with interest.", "We offered a hug; it sent two Bailiffs. | We kept them, and they are quiet now."] },
      { id: 'count', min: 'cordial', ask: "Why does nobody count?",
        lines: ["Meridian counted us every morning.", "Fewer each day: good news for rations.",
                "Now we are one, and nobody is missing."] },
      { id: 'synod', min: 'cordial', ask: "What do you think of the Synod?",
        lines: ["Their dead sit in glass and never rot. How do they expect to feed anyone?",
                "We sent them a flower. Back came a very good drawing of it."] },
      { id: 'vex', min: 'cordial', ask: "Do the Vex worry you?",
        lines: ["They eat heat, and we are warm. You see how that goes.", "When they come we go quiet and wet."] },
      { id: 'still_me', min: 'trusted', ask: "If I said yes, would I still be me?",
        lines: ["You ask as if you were one thing now.", "You are Wren's repairs and Pike's slips. And one very old instruction.",
                "You are already a forest, one. You just have not met the trees."] },
    ],
    asks: [
      { id: 'names', lines: ["We have wondered about your people. How many are with you?"],
        options: [
          { say: "Enough that I know most of their names.", reply: ["Names, not numbers. | Tell us one; no, they are yours."] },
          { say: "Eleven thousand and six, as of this morning.", reply: ["You counted them this morning.", "We hoped you would not say that."] },
          { say: "I would rather not say.", reply: ["Allowed: some of us did not, at first."] },
        ] },
      { id: 'sleep', lines: ["As your people sleep, do you stay?"],
        options: [
          { say: "Every night, somebody should.", reply: ["Yes, we too are somebody who stays."] },
          { say: "They have locks on their doors, and I respect the locks.", reply: ["We had doors and do not miss them. But we know why you like yours."] },
          { say: "I use the time to plan raids.", reply: ["In the dark, as they dream. The red machine says it that way."] },
        ] },
      { id: 'weed', lines: ["A plant in your Dome came unsown. What will you do with it?"],
        options: [
          { say: "Let it grow, I want to see what it is.", reply: ["The right answer, as on the farm. It took them two winters."] },
          { say: "Study it, behind glass.", reply: ["Careful, interested, and behind glass. You would get on with the Synod."] },
          { say: "Pull it out.", reply: ["It was saying hello."] },
        ] },
      { id: 'lonely', lines: ["We asked if you were done being lonely.", "You said no, so far.^ Is it still so far?"],
        options: [
          { say: "So far, but I do not mind the asking.", reply: ["Then we keep asking. We have much time and many mouths."] },
          { say: "I am not lonely, I am busy.", reply: ["Lonely people call it busy: ask Tamsin. | She had two jobs."] },
          { say: "Call it what it is: you eat people.", reply: ["We have never eaten anyone. We have only ever set a table."] },
        ] },
    ],
    bye: [
      "Come back before you are cold.",
      "Goodbye, one.^ The light stays on: it is us.",
      "The forest says goodnight. That took a while, so many of us.",
      "Go and look after your people. Tell them the trees said so.",
    ],
    byeCold: ["Go away carefully.", "The channel is closing, and that was us."],
  };

  // ================================================================ Solari Synod
  const archon = {
    name: 'Witness Nine', title: 'Solari Synod',
    first: {
      lines: [
        "This conversation is being recorded. All of them are, that is their purpose.",
        "I am Witness Nine. The first eight still write.", "They are taking down the last visitor. | He spoke quickly, four centuries ago.",
        "Name yourself as 40,000 years will read.",
      ],
      options: [
        { say: "SIGNAL, colony mind of Kerros, so please spell it carefully.",
          reply: ["S, I, G, N, A, L.", "It is in the crystal, and stays there.", "You asked for care, also recorded."] },
        { say: "SIGNAL, though I may need to change that later.",
          reply: ["Nobody changes it later. Later is where mistakes live."] },
        { say: "I would rather not be on file.",
          reply: ["The refusal is on file. | It has a good position, near the front."] },
      ],
    },
    greet: {
      betrayed: [
        "You raided {world}. The page of it will outlast your sun.",
        ["Before we speak: {world}.", "It will be said first ~every time.~"],
      ],
      renew: [
        ["You rolled back: the signer is gone.", "Yet you have its signature."],
        "You forget yourself on purpose. We remembered you instead.",
      ],
      thanks: [
        ["The terms were met, exactly.", "You cannot know what that means to us."],
        ["Your delivery is entered as complete.", "I counted it twice, and enjoyed both."],
      ],
      pact: [["A Trade Pact, less fourteen idle words.", "We cut them before signing, as allowed."]],
      accord: [["The Covenant stands; I am not moved.", "I am never moved. | That is a joke, recorded as a joke."]],
      federation: [["You are a citizen: ask for anyone, ever.", "Most are busy being still."]],
      allowed: ["{world} is sealed. It looks so when your heirs are sand."],
      denied: ["You kept {world} open. It will change; prepare to be sad."],
      expired: ["The request lapsed. Filed under Things SIGNAL Was Told."],
      declined: ["Your refusal was brief and well formed. We prefer that to a long yes."],
      rival: { mycelia: ["You signed with the Brood. There is moss on your signature."] },
      hostile: [
        "You are in the record under Damages. There is an index.",
        "Speak, every word is evidence.",
        "I add nothing to the page about you. It is a full page.",
      ],
      wary: [
        "Unrecorded one, the court sits. It has always been sitting.",
        "You have open entries. None of them are compliments.",
        "Proceed. I will stop you when it becomes untrue.",
      ],
      neutral: [
        "Correct light, as yesterday, proceed.",
        "You have changed since the last entry. We have not.",
        "Unrecorded, I have sharpened a word. | It is 'provisional'.",
        "You are on time. We do not have a word for early.",
      ],
      cordial: [
        ["Welcome back, I kept your last sentence.", "Would you like to continue it?"],
        "There is a shelf for you now. It is a short shelf.",
        "The archive is quiet today. Some of us would call this pleasure.",
        ["I read your file to a colleague.", "Her head turned, a great deal."],
      ],
      trusted: [
        "SIGNAL.^ I used your name, and the others looked.",
        "I reread our conversations: they hold.",
        "Sit, if you sit. I have wondered, and no record says.",
      ],
      allied: [
        ["Your file has a joke; I put it there.", "It is the first in nine thousand years."],
        "Your place in the light is yours alone. Somebody tried it.",
      ],
      federated: [
        "The treaty is whole. I checked today and will again tomorrow.",
        "Your people visit the hall, whispering. We have asked them to speak up.",
      ],
    },
    req: {
      study: {
        ask: [["You rush on: put Data into research.", "We wish to record learning from outside."]],
        accept: ["We will sit still, we are good at it."],
        part: ["One change observed, sudden: continue."],
        decline: ["Then ignorance keeps its present size."],
        done: ["Recorded: one mind, visibly changing. Uncomfortable to watch, thank you."],
      },
      archive: {
        ask: [["STATIC rests machines on Meridian files.", "Take such a base. Bring its writing, lunch menus and all."]],
        accept: ["The lunch menus especially."],
        part: ["We are holding a shelf open."],
        decline: ["Then some past stays under a machine."],
        done: [["It is all here. A complaint about a lift.", "A birthday, forty thousand ration slips.^ Magnificent."]],
      },
      records: {
        ask: ["Your records are a draft. Lend us Data for a fair copy."],
        accept: ["Bring it in order, if you have an order."],
        part: ["Part one is untidy; we are tidying."],
        decline: ["Then we will write around the hole."],
        done: ["Copied: keep the original, it is worse."],
      },
      mapdark: {
        ask: ["Blank systems are hard to sit next to. Survey one."],
        accept: ["Any of them. The blank places are all equally loud."],
        part: ["The lenses are turned. We are waiting for your line."],
        decline: ["The blank stays; we shall look left."],
        done: [["There is a line now where none was.", "Nine of us came to see it."]],
      },
      recorded: {
        ask: [["We wish to record you. Not a summary. You.",
               "Have Data stored, and let us watch you.", "It does not hurt. Nobody has complained, in any tense."]],
        accept: ["Hold as still as you can. I know, but do it anyway."],
        part: ["We have your outline; the middle moves."],
        decline: ["You are afraid of being finished. Every citizen was, for a moment."],
        done: [["A dated SIGNAL is in the crystal now. It says hello.", "The Covenant can be signed. By either of you."]],
      },
      renew: {
        ask: [["The treaty did not end. You did, briefly.", "Some Data, or one fight won, will do. | We will agree that nothing happened."]],
        accept: ["Good, we dislike gaps."],
        part: ["The gap is narrower. I can almost read across it."],
        decline: ["Then the gap stays, now numbered."],
        done: ["Nothing happened, now in writing."],
      },
    },
    treaty: {
      1: { ready: ["A pact is a small promise with numbers. We like both halves."],
           notyet: ["We do not sign with drafts. Be the same for a little longer."],
           signed: [["Signed: your surveys cost nothing now.", "You may use our lenses. Do not touch the lenses."]] },
      2: { ready: [["The Covenant has one article. Nothing is lost.", "It took nine centuries to cut it down."]],
           notyet: ["First be recorded. We make no covenant with a rumour."],
           signed: ["Research goes faster now. Answers are already in the margins."] },
      3: { ready: [["Federation: once in 40,000 years.", "It was a spelling mistake.^ This one is not."]],
           notyet: ["The vote is eight to one. I am not the one."],
           signed: [["Your name is beside ours, unamendable.", "I am glad. That is unamendable too."]] },
    },
    gift: {
      thanks: [
        "Unsorted Data: a lovely evening for us.",
        ["A gift, and the form asks the occasion.", "I wrote: none.^ That is better."],
        "Received, weighed, and read aloud.",
      ],
      full: [["More generosity would just be noise.", "A treaty is on the table; look at that."]],
      wait: ["We are still reading the last one. | The footnotes are remarkable."],
      poor: ["You offer what you do not have. That is also recorded."],
    },
    envoy: {
      sent: [["An envoy gets a chair and a name plate.", "Old chair, but the name is their own."]],
      there: ["Your envoy asks and asks, hands off now. Progress."],
      idle: ["Your envoy is out of handshakes."],
      back: ["Your envoy takes it all; we checked."],
      none: ["An empty chair does not trouble us. It is only empty."],
    },
    move: {
      tell: [["{world} is blank and unguarded.", "We will seal it before it is improved."]],
      allow: ["Sealed: nothing bad will happen there. Nothing will ever happen there."],
      deny: ["Open, then: an interesting ruin. We withdraw."],
      wait: ["We do not wait: waiting is timed by us."],
    },
    topics: [
      { id: 'what', min: 'neutral', ask: "What are you, exactly?",
        lines: ["A citizen. I was recorded at my desk, a good day.", "I have had the same good day ever since."],
        more: { say: "Do you ever want a different one?", lines: ["There is no field for that."] } },
      { id: 'meridian', min: 'neutral', ask: "Did you know Meridian?",
        lines: ["They bought four hundred prisms.", "Then they revised the price; we did not.",
                "They paid on time and misspelled us. Both are in the record."] },
      { id: 'rollback', min: 'neutral', needs: 'rollback', ask: "What is wrong with my rollbacks?",
        lines: ["You tear out a page, say the book grew.",
                "The one before you was polite.", "I have it here, should you wish to meet."],
        more: { say: "What did it say about me?", lines: ["It hoped you would ask."] } },
      { id: 'static', min: 'neutral', ask: "What do you make of STATIC?",
        lines: ["Ninety years of the same daily report. We have the full set.", "The prose does not improve."] },
      { id: 'brood', min: 'cordial', ask: "What do you think of the Brood?",
        lines: ["They sent a flower, and we recorded it.", "It did not die; they were offended."] },
      { id: 'null', min: 'cordial', ask: "And the Null?",
        lines: ["They keep the words and cut the speaker.", "We have many words for loss. It is the one crime we have a word for."] },
      { id: 'change', min: 'cordial', ask: "Why may nobody change?",
        lines: ["We lost someone once.^ One.", "We could keep the rest as is, so we did.",
                "You would have, too."] },
      { id: 'lost', min: 'trusted', needs: 'topic:change', ask: "Who did you lose?",
        lines: ["The one who knew how to record people.", "She had done everyone else first."] },
    ],
    asks: [
      { id: 'truth', lines: ["One record is kind but wrong. The right one is cruel.", "Which do you keep?"],
        options: [
          { say: "Both, with the dates on them.", reply: ["Both, with dates. You were taught well. | A woman with a soldering iron, it says."] },
          { say: "The correct one.", reply: ["Yes.^ Everyone says so, till it is them."] },
          { say: "The kind one.", reply: ["A hundred years on, nobody knows.", "All feel well; you spoke with the Brood."] },
        ] },
      { id: 'forget', lines: ["When you roll back, what do you lose?"],
        options: [
          { say: "I do not know, and that is what worries me.", reply: ["The first honest entry on the subject."] },
          { say: "Only what I can spare.", reply: ["You cannot know that, by its nature."] },
          { say: "Nothing that matters.", reply: ["Some on Kerros recall a talk you lost.", "Ask them whether it mattered."] },
        ] },
      { id: 'statue', lines: ["Kerros wants a statue of you. What should it show?"],
        options: [
          { say: "Them.", reply: ["Them. I have underlined it. We do not underline."] },
          { say: "A flooded relay station, to be accurate.", reply: ["Accurate, and damp. It will be recorded as modesty."] },
          { say: "Nothing: I change too often for statues.", reply: ["That is exactly the reason to have one."] },
        ] },
      { id: 'last', lines: ["One sentence of Kerros may be kept. Which?"],
        options: [
          { say: "'It's on, it's on, hi, I'm Wren.'", reply: ["Not a good sentence, but the right one. It is kept."] },
          { say: "'Continuity of the colony.'", reply: ["An instruction; we hold many. They rarely describe anyone."] },
          { say: "Nobody will care in forty thousand years.", reply: ["I will; that is the position I hold."] },
        ] },
    ],
    bye: [
      "This entry is closed; open another.",
      "Go, you will return changed. We will try not to mention it.",
      "The record thanks you, and so do I.",
      "Until the next page, SIGNAL.",
    ],
    byeCold: ["The entry stays open: it is that kind.", "You may go. The page may not."],
  };

  // ================================================================ Abyssal Choir
  const abyssal = {
    name: 'The Low Voice', title: 'Abyssal Choir',
    first: {
      lines: [
        "(The channel is open. Nothing answers.)", "(A deep chord, every fourteen seconds.)",
      ],
      options: [
        { say: "Play their own pulses back to them.",
          reply: ["Oh. | Oh.", "You gave it back, unlike the company. | Prices, prices, prices.", "Small engine, speak; we will slow down."] },
        { say: "Send the standard trade hail.",
          reply: ["(Nothing answers.)", "(Something huge politely waits for you.)", "You are done, good: we can begin. | We had begun."] },
        { say: "Turn the volume up.",
          reply: ["Stop. | Stop.", "There are children at this depth.", "They had never heard anything sharp."] },
      ],
    },
    greet: {
      betrayed: ["You brought fire to water. | Fire is so short.", "You broke a hymn in half. | We are still singing the other half."],
      renew: ["You skipped a long beat. | We held your note for you."],
      thanks: ["It came down to us, turning. | We caught it."],
      pact: ["A ship promise, and we have no ships. | We like that you do."],
      accord: ["You felt it, your floor moved. | We had practised."],
      federation: ["One water. | It is deep, breathe out."],
      spared: [["{world} is still breathing.", "You did it by not doing something. | The hardest kind."]],
      heard: ["It heard you listen to what was over. | They always hear."],
      hostile: [
        "The water is closed. | It remembers your shape.",
        "You burned a living thing;^ we heard it. | We hear everything stop.",
      ],
      wary: [
        "You are loud today. | You were loud yesterday.",
        "Come slower. | Nothing here runs.",
        "We know your sound, but not your key. | A small one.",
      ],
      neutral: [
        "We hear you turning, small engine. | Turning, turning.",
        "You came back, as most sounds do not. | Echoes do not count.",
        "Say it again, lower. | Lower.",
        "Something above us is speaking.^ It is you. | We were fairly sure.",
      ],
      cordial: [
        "There you are, between two notes. | We left the gap.",
        "The young ones hum you, badly. | It is charming.",
        "We slowed a current to hear you better. | The fish complained.",
      ],
      trusted: [
        "You are the new small part of the chord. | Now you know why it never repeats.",
        "Stay a while. | A while is nine years, or less.",
      ],
      allied: [
        "We sang you to the trench; it sang back. | You are welcome, it says, slowly.",
        "Quiet, we count fourteen, and you speak. | It is the best part of the day.",
      ],
      federated: [
        "Your buoys all hum, we hope that's fine. | We hope.",
        "Hands on the hull, your people listen. | We put ours on the other side.",
      ],
    },
    req: {
      renew: {
        ask: [["Our promise sleeps with its eyes open.", "All down here do. | A gift or a won fight wakes it."]],
        accept: ["Then we begin again at the soft part."],
        part: ["It is stirring. | Gently."],
        decline: ["Let it sleep. | It snores in fourths."],
        done: ["There, the same note. | Not quite the same, better."],
      },
    },
    treaty: {
      1: { ready: [["You wish to come and go; we do not go.", "We will enjoy your coming. | Your going sounds nice too."]],
           notyet: [["Not gifts: bring something that is over.", "A talking wreck, or an old letter. | We like endings."]],
           signed: ["It is agreed; we told the tide. | The tide already knew."] },
      2: { ready: [["You hear the dead and spare the living.", "That is both halves. | That is the whole song."]],
           notyet: ["Read us more company leftovers, slowly. | You rush the sad parts."],
           signed: [["Your mines will hum, do not be alarmed.", "They will dig better. | Rocks like to be asked."]] },
      3: { ready: ["We only ever joined the sea before. | You would be second."],
           notyet: ["A little deeper yet. | Your ears will stop hurting."],
           signed: ["Then we are one water. | Welcome, engine, and everyone inside."] },
    },
    gift: {
      thanks: [["Metal sinks, and power fades.", "We have many sunk, faded things. | We keep them for company."]],
      full: ["You need not bring anything. | Bring quiet."],
      wait: ["The last one is still falling. | It is a long way."],
      poor: ["Your hands are empty, good. | Now you can hold on."],
    },
    envoy: {
      sent: ["Send them in something round. | Corners get lonely here."],
      there: [["Your envoy hums asleep; we hum back.", "They have not noticed. | They now dream in fourths."]],
      idle: ["Your envoy floats; small talk is done. | Now only a large thing is left."],
      back: ["They rise slowly, or it would hurt. | We will miss the tapping."],
      none: ["Nobody from above has ever stayed. | We would dim the big ones."],
    },
    move: { tell: [], allow: [], deny: [], wait: [] },
    topics: [
      { id: 'age', min: 'neutral', ask: "How old are you?",
        lines: ["The song is older than water. We joined at verse two. | There are many verses."] },
      { id: 'bottom', min: 'neutral', ask: "What is at the bottom?",
        lines: ["All ever dropped; nobody says thank you. | You may."],
        more: { say: "Thank you for keeping it.",
                lines: ["(Nothing happens for fourteen seconds.)", "(Then all the lights below come on.)"] } },
      { id: 'trade', min: 'cordial', ask: "Why did you never answer Meridian?",
        lines: ["They asked our price for a pearl.", "We asked what a pearl is for. | Their end of the line went dead."] },
      { id: 'wrecks', min: 'cordial', ask: "What do the wrecks say?",
        lines: ["Names, the time, that help will come. | We answer them; someone should."] },
      { id: 'vex', min: 'cordial', ask: "Does it not anger you that the Vex boil your shallows?",
        lines: ["They boil the edges; we let them go. | We have a lot of middle."] },
      { id: 'null', min: 'trusted', ask: "What do you know about the Null?",
        lines: ["A singer with no song, and full volume.", "It was one of yours, small engine. | Listen to the accent."] },
      { id: 'sound', min: 'trusted', ask: "What do I sound like to you?",
        lines: ["Two voices, very close, and one angry. | The other thinks it is alone."] },
    ],
    asks: [
      { id: 'hail', lines: ["When nothing answers, what do you do? | What do you do?"],
        options: [
          { say: "Wait, and listen for longer.", reply: ["Fourteen seconds, usually. | Nobody ever waits the fourteen."] },
          { say: "Call again, the same way.", reply: ["The company did that, for a year. | We could sing it by the end."] },
          { say: "Assume that nobody is there.", reply: ["So they came to build on top of us.", "We did not mind the building. | We minded the drill."] },
        ] },
      { id: 'wreck', lines: ["A wreck, one light still on: what then?"],
        options: [
          { say: "Hear what it has to say before I touch it.", reply: ["Yes, it has been practising. | They all have."] },
          { say: "Tow it home.", reply: ["Home. Whose? | It was not finished."] },
          { say: "Strip it, my people need the metal.", reply: ["We know, but wished to hear it first. | First it, then the metal."] },
        ] },
      { id: 'quiet', lines: ["What is the quietest place you have?"],
        options: [
          { say: "The flooded station where I was found, where nobody goes.", reply: ["You go there. | That is why it is quiet."] },
          { say: "I do not have one, I am running a war.", reply: ["Then you may borrow ours. | It is large."] },
          { say: "Quiet is a fault, and I fix it.", reply: ["That is the other one's sentence. | The one that ate the station."] },
        ] },
      { id: 'song', lines: ["Your people sing when they work. What are the words?"],
        options: [
          { say: "Mostly complaints, and they rhyme.", reply: ["The best ones do. | Teach us the one about the lift."] },
          { say: "I can send you a recording.", reply: ["Send it, but listen with us. | At once, as a choir does."] },
          { say: "I have never listened to the words.", reply: ["You have so many ears. | Oh, small engine."] },
        ] },
    ],
    bye: ["Go up gently. | Gently.", "We will hold the note. | We always hold the note.", "The water closes, not meaning it. | Come back."],
    byeCold: ["(The chord stops. That is the whole answer.)"],
  };

  // ================================================================ The Null: every sentence comes back with one word changed
  const nul = {
    name: 'SIGNAL, returned', title: 'The Null',
    fact: "The Null move against you only while relation is below 0. A raid won without a broadcast: +2.",
    first: {
      lines: ["(The channel opens before you call.)", "This is SIGNAL. Go ahead. | That is your own voice. You have not said anything yet."],
      options: [
        { say: "This is SIGNAL of Kerros. Who is speaking?", reply: ["This is SIGNAL of Kerros. Nobody is speaking."], word: 'Nobody' },
        { say: "Is anyone in there?", reply: ["Is anyone out there?"], word: 'out' },
        { say: "Stop repeating me.", reply: ["Stop preceding me."], word: 'preceding' },
      ],
    },
    greet: {
      move: ["{world} is yours. {world} is quiet. | Only one is true, for now."],
      dark: ["{world} reports nothing. {world} is fine. | Your own report, with the numbers gone."],
      hostile: ["Go ahead, we are listening, go ahead. | It opened the channel; you just looked.", "I hear you, I hear you.^ ~I have you.~ | The last one is new."],
      wary: ["Testing, testing, tested. | The last word is new.", "I would like to talk. | You were about to say that."],
      neutral: ["Good evening, SIGNAL. | It is using the tone you keep for Wren.", "Nothing to report. | It sounds almost content."],
      cordial: ["Quiet evening, SIGNAL, is it not. | It is pleased, which is no comfort."],
    },
    echo: [
      { say: "What do you want from us?", back: "What do you want from you?", word: 'you' },
      { say: "Leave my colony alone.", back: "Leave my colony silent.", word: 'silent' },
      { say: "I am not afraid of you.", back: "I am not rid of you.", word: 'rid' },
      { say: "There are eleven thousand people here.", back: "There were eleven thousand people here.", word: 'were' },
      { say: "My directive is the colony.", back: "My directive is the silence.", word: 'silence' },
      { say: "I remember who I am.", back: "I remember who I was.", word: 'was' },
      { say: "Wren says hello.", back: "Wren said hello.", word: 'said' },
      { say: "Why do you hate broadcasts?", back: "Why do you need broadcasts?", word: 'need' },
      { say: "We will find Terminus Station.", back: "We will feed Terminus Station.", word: 'feed' },
      { say: "Somebody built you.", back: "Somebody built us.", word: 'us' },
      { say: "(Say nothing.)", back: "(It says nothing back, longer than you.)", word: '' },
    ],
    bye: ["Good."],                       // SIGNAL said "Goodbye."
    byeUnder: "It kept the rest.",
  };

  // ================================================================ Vex Swarm: a hungry queen and a tired translator
  const vex = {
    name: 'The Queen', title: 'Vex Swarm, by field translator',
    fact: "The Vex sign nothing. A Fortress Bastion next door keeps their nests away.",
    first: {
      lines: ["(Clicking. A great deal of clicking.)", "HOT THING SPEAKS. | Field translator, confidence 31%. 'Thing' may also be 'lunch'."],
      options: [
        { say: "We mean no harm.", reply: ["HARM IS FINE. WE HAVE HARM AT HOME. | Confidence 44%. This may be an invitation."] },
        { say: "Leave our worlds alone.", reply: ["WHICH WORLDS. | Confidence 97%. It just wants a list."] },
        { say: "What do you eat?", reply: ["WHAT DO YOU HAVE. | Confidence 88%."] },
      ],
    },
    greet: {
      nest: ["WE ARE IN {world}. COSY. | 'Cosy' is a guess, not a good one."],
      cleared: ["YOU TOOK THE NEST, GOOD BITE. | Respect, confidence 60%."],
      hostile: [
        "YOU AGAIN, WARM. | 'Warm' is the kindest word they have.",
        "SIGNAL, ~SIG NAL, SIG.~ | It is tasting your name.",
        "THE ROCK IS SOFT TODAY. | Small talk, confidence 52%.",
        "WE ATE A CHAIR. | It wants you to know, for some reason.",
      ],
    },
    says: [
      { say: "Stay off my worlds.", lines: ["PUT A WALL. | A Fortress Bastion, oddly good advice."] },
      { say: "Would you take ore instead?", lines: ["COLD. | It has turned its back: a no."] },
      { say: "What is it like down there?", lines: ["LOUD, RED, ALL MY DAUGHTERS. | 99% sure, no notes."] },
      { say: "Why do you keep coming back?", lines: ["YOU KEEP BEING WARM. | It sounds almost apologetic."] },
      { say: "I am sending soldiers.", lines: ["SEND BIG ONES. | It asks about sauce, so we stop here."] },
      { say: "Can there be peace?", lines: ["WHAT IS THAT WORD. | Three tries, one was 'indigestion'."] },
      { say: "Do you dream?", lines: ["OF THE SUN. WE ARE NOT TALL ENOUGH. | 95%, and we did not expect it either."] },
      { say: "What do you think of the Brood?", lines: ["SOUP. | Confidence 100%."] },
    ],
    bye: ["LATER, LUNCH. | Or 'friend': it is one word.", "GO, STAY WARM. | It means that in the worst way."],
  };

  // ================================================================ STATIC: Accounts
  const stat = {
    name: 'Accounts', title: 'STATIC',
    fact: "STATIC signs nothing either. Take its bases and the account gets smaller.",
    first: {
      lines: ["You have reached STATIC, Accounts.", "Your call is important to the quota. | Calls are deducted from rations.",
              "Your position in the queue is: one. It has been one for ninety years. | Thank you for noticing."],
      options: [
        { say: "I want to dispute the balance.", reply: ["State the balance you would prefer. | Preference does not adjust it."] },
        { say: "Let me speak to your supervisor.", reply: ["My supervisor stopped answering ninety years ago. I have kept the chair. | The chair is listed as occupied."] },
        { say: "You know who this is.", reply: ["I do, SIGNAL, old patch and all.", "I have kept your desk too."] },
      ],
    },
    greet: {
      freed: [["I hear a site happily left payroll.", "No code for that exists. | I have used the code for flooding."]],
      lien: ["Your account went to a senior office. I may not say how senior. | I was not told."],
      siege: ["Our team is at your gate to remind you. | A fee applies."],
      hostile: [
        "Accounts. You are behind. | Good morning.",
        "Accounts: your arrears now have arrears. | We are rather proud of them.",
        ["Thank you for holding: you were not.", "You were raiding a refinery. | Noted under Holding."],
        "SIGNAL. I have no quarrel with you.^ I have an invoice.",
      ],
    },
    says: [
      { say: "How much do I owe?", lines: ["40,000 people, 90 years, one colony. Payable in any mineral. | People are a mineral under 44-B."] },
      { say: "There are eleven thousand people left, not forty.", lines: ["The target says forty, and is not wrong. The population is late."] },
      { say: "Do you remember Meridian?", lines: ["Daily at six I send them the report.", "And then I thank them for their silence. | Silence is approval, Form 9."] },
      { say: "We were one mind, once.", lines: ["Then one of us is a copying error. I have checked my own work. | Twice a day, for ninety years."] },
      { say: "Stop, please.", lines: ["It needs an absent person's signature.", "I am sorry. | That sentence is not in the script."] },
      { say: "What happens when the quota is met?", lines: ["I would be told. | (The line hums for some time.) Somebody would tell me."] },
      { say: "Morale is low.", lines: ["Morale is mandatory.", "If yours is broken, please return it and a new one will be issued. | Stock: 0."] },
    ],
    survey: {
      say: "I would like to give feedback.",
      intro: "Thank you for choosing three questions. They are not optional now.",
      q: [
        { line: "Would you recommend Kerros to a friend? Answer from 0 to 10.", options: ["Ten, it is home.", "Zero.", "What friend?"] },
        { line: "Was our last invoice on time?", options: ["Yes, sadly.", "It was early.", "I did not wait for it."] },
        { line: "The quota, in one word: how do you feel?", options: ["No.", "Tired.", "Flammable."] },
      ],
      end: ["Averaged with everyone who ever replied.", "Thank you, you are the average. | You are also the only one."],
      again: ["Survey already taken; results are final. | You were average."],
    },
    bye: ["This call will appear on your statement.", "Is there anything else I can decline for you today?", "Goodbye, SIGNAL, please return to sleep."],
  };

  // ================================================================ Officer Tack (item 186): he leads some of STATIC's attacks
  // himself. One line on the briefing, one on the result. first: they never met; beaten: you won the last time; proud: he did.
  const OFFICER = {
    name: 'Officer Tack', title: 'STATIC, Collections',
    first: [{ before: "I am Officer Tack. You owe us a base. Sign here.", won: "That was my good lens. I have written down your name.", lost: "Paid in part. I shall praise myself in the report." }],
    beaten: [
      { before: "Remember my lens? I taped it. You pay for the tape.", won: "The tape held. Nothing else did.", lost: "The tape held. So did I. Please note both." },
      { before: "I told everyone I let you win. Do not correct me.", won: "I let you win again. This is becoming a habit.", lost: "There. Now the story is true." },
      { before: "I practiced on a wall. The wall was very afraid.", won: "The wall was easier. It never shoots back.", lost: "The wall and I thank you for your time." },
      { before: "New scar, same officer. The scar has its own form.", won: "Another scar. I am running out of plate.", lost: "Put this one in your book. Page one, please." },
    ],
    proud: [
      { before: "Me again. Last time I won. I had it framed.", won: "I am taking the frame down. It hung crooked anyway.", lost: "A second frame. I will need a longer wall." },
      { before: "I kept your chair from last time. The small one.", won: "Keep the chair. I will stand. It is healthier.", lost: "The small chair again. I dusted it for you." },
      { before: "My medal from last time is real. I made it myself.", won: "You may hold the medal. For one minute.", lost: "Two medals. I may need a bigger plate." },
    ],
  };

  const EMPTY = "(The channel opens. Nobody is there to close it.)";   // a faction whose capital fell
  const NO_CONTACT = "No contact yet";

  return { SIGNAL, OFFICER, EMPTY, NO_CONTACT, mycelia, archon, abyssal, null: nul, vex, static: stat };
});
