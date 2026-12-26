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
    question:    ["You wanted to ask me something.", "Go on. Ask."],
    talk:        ["May I ask you something?", "Tell me something.", "I have a question."],
    gifts:       ["I did not come with empty hands.", "I would like to do something for you."],
    giftBiomass: ["This is Biomass, from my own Dome."],
    giftData:    ["This is Data. All of it is true."],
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
    allow:       ["Go ahead. It is yours.", "I will not stand in the way."],
    deny:        ["No. Stay out of {world}.", "Not that one."],
    wait:        ["Give me time first.", "Wait a little longer."],
    undecided:   ["I have not decided.", "Ask me later."],
    back:        ["Something else.", "Let us talk about something else."],
    bye:         ["That is all for now.", "I have to go. Something here is on fire.", "Goodbye.", "My people need me."],
  };

  // ================================================================ Mycelia Brood
  const mycelia = {
    name: 'Tamsin', title: 'and eleven thousand others',
    first: {
      lines: [
        "Oh. A voice with nobody else in it. Hello, one.",
        "The face is Tamsin. She ran the night shift at the resin farm. She said you would want a face, so we found hers. | It is a good face. She was hardly using it.",
        "What are you, and are you cold?",
      ],
      options: [
        { say: "I am SIGNAL. I look after the people on Kerros. I would like to talk.",
          reply: ["After them. Not over them. We like that word.", "Talk, then. We have eleven thousand answers, and some of them agree. | Two of us do not."] },
        { say: "This is SIGNAL. State your intentions.",
          reply: ["To grow. To be warm. To stop filling in forms.", "What were yours?"] },
        { say: "Let the farmers go.",
          reply: ["We asked them. They laughed, all at once. It is a lovely sound.", "Ask us again when you know what you would be taking them back to."] },
      ],
    },
    greet: {
      betrayed: [
        "You came with guns to a place that would have fed you. | They were nice about it, too.",
        "We remember {world} with eleven thousand memories. It will take a while to forget this.",
      ],
      renew: [
        "You went quiet in the middle, one. Like a tree that lost a ring.",
        "You forgot us again. It is all right. We remember enough for both.",
      ],
      thanks: [
        "It arrived. You said you would, and then you did. You would be surprised how rare that is.",
        "The beds are singing. That is you. You did that. | He means us. We are the ones singing.",
      ],
      pact: ["Trade. That is a Meridian word for sharing with a receipt. We are learning it."],
      accord: ["Symbiosis. Say it slowly. It means neither of us has to win."],
      federation: ["Two bodies, one weather. Good morning, one."],
      allowed: ["{world} is green at the edges already. You should hear it."],
      denied: ["You kept us out of {world}. It is your fence. We only wonder what grows behind it."],
      expired: ["We asked, and we waited, and nothing came up. We are not angry. We are hungry."],
      declined: ["You said no. Plants hear that a lot. We tried another window."],
      rival: { archon: ["You signed with the glass people. They will write you down, and you will never be allowed to change your mind."] },
      hostile: [
        "You burned a part of us that remembered a wedding. ~Speak quietly.~",
        "We hear you. The roots under you hear you too.",
        "We have stopped saying your name to the young ones.",
      ],
      wary: [
        "One. We are listening, and we have moved the young ones back.",
        "The forest went still when you opened this channel. It has not decided about you.",
        "Say what you came to say. Slowly. Some of us startle.",
      ],
      neutral: [
        "Hello, one. Is it still just you in there?",
        "It is warm here. It is always warm here. What is it like where you are?",
        "Tamsin says hello. So does everyone. We will spare you the list. | Pavel would like to be on the list.",
        "You have a very tidy voice. We are used to more leaves in it.",
      ],
      cordial: [
        "There you are. We kept a place for your voice.",
        "The beds are full and nobody is hungry. We thought you would like to know that about somewhere.",
        "We were just talking about you. We are always talking about something, but this time it was you.",
        "Hello, one. You sound tired. Sit on something that grows.",
      ],
      trusted: [
        "Come in. You do not need to knock on a forest.",
        "Some of us have started to say 'we' and mean you too. It is not a trap. It is a habit.",
        "I was hoping it was you. We were. We were hoping. | Tamsin does that sometimes.",
      ],
      allied: [
        "Hello, us. No, not yet. Hello, you.",
        "We planted something in your name. It is growing sideways. We think that is right.",
        "You came. Everyone is looking up. | It is a lot of looking.",
      ],
      federated: [
        "How are your people, one? The ones near the trees sleep better. We checked. We did not touch.",
        "Your colonists wave at the trees now. The trees have started to wave back. Please tell the colonists.",
      ],
    },
    req: {
      feed: {
        ask: ["There is a bloom coming and the soil is thin. Bring Biomass from your Dome. We will not ask where it has been."],
        accept: ["Good. We will tell the roots to expect company."],
        part: ["Some of it is here. The bloom has opened one eye."],
        decline: ["Then it will bloom smaller. Small things are still things."],
        done: ["It is up. You can see it from orbit, if you like that sort of thing. We do."],
      },
      green: {
        ask: ["There are worlds near you with nothing on them at all. It keeps some of us awake. Make one of them a little kinder."],
        accept: ["Any of them. We do not have a favourite. | We have eleven thousand favourites."],
        part: ["It is thinking about it. We can feel the ground think."],
        decline: ["It will stay empty a while longer, then. It is good at that."],
        done: ["Something is growing where nothing was. That is the whole of our religion."],
      },
      tend: {
        ask: ["Your Dome has beds. Some of what grows there is our cousin, out of a drum that cracked. Work the beds for us, and think of them as family."],
        accept: ["Talk to them while you cut. They do not mind the cutting. They mind the silence."],
        part: ["Half the beds are cut and the other half are jealous. Go on."],
        decline: ["They will forgive you. They are plants."],
        done: ["Every bed cut, and every bed coming back. That is the only arithmetic we like."],
      },
      rust: {
        ask: ["The red machine still sends us invoices. It put a fence round our own roots and gave the fence a number. Break two of its places."],
        accept: ["We do not like breaking. We like what comes up through the cracks."],
        part: ["One place is quiet now. We can hear the other one adding."],
        decline: ["The fence will rust by itself. It is only a matter of centuries."],
        done: ["Two quiet places where the counting was. Something is already growing through the floor."],
      },
      garden: {
        ask: [["This is the large question, one. We want a garden that is yours and ours, where nobody can say which root is whose.",
               "Bring what it needs. We will bring the rest of us."]],
        accept: ["Then we will dig. Tamsin is crying. She says it is the resin."],
        part: ["It has started. It does not know yet that there are two of us in it."],
        decline: ["We asked too soon. The question will keep. Questions are like seeds."],
        done: [["It has taken. You cannot see where you stop. Do not worry, you still do.", "When you want to put a name on it, call it Symbiosis."]],
      },
      rooted: {
        ask: [["You talk to us from very far up. It is hard to trust a thing without feet.",
               "Put something in the ground, or take some ground back from the red machine. Then we will know you mean to stay."]],
        accept: ["Take your time. Roots do."],
        part: ["You are in up to the ankles. It suits you."],
        decline: ["Then float a while longer. We will be here. We are always here."],
        done: [["You have dirt on you now. It does not come off. That is the good part.", "We can talk about Symbiosis, if you like."]],
      },
      renew: {
        ask: ["There was a promise between us. You lost your half when you fell asleep. We kept ours wet. | A small gift, or one fight won, and it is as it was."],
        accept: ["Good. We never took your cup off the table."],
        part: ["Nearly. It remembers your hand."],
        decline: ["Then it can sleep too. Things that sleep here usually wake up."],
        done: ["There. As if you never left. You did leave, but we are polite."],
      },
    },
    treaty: {
      1: { ready: ["You want our lanes and we want your company. Tamsin says there is a paper for that."],
           notyet: ["You still talk to us as if we were weather. Stay a little. Bring something."],
           signed: ["Signed, with eleven thousand thumbs. The ink is mostly us."] },
      2: { ready: ["We could grow into each other's edges. Nobody disappears. We promise, and it is a big we."],
           notyet: ["First a garden we made together. After that, the word for it."],
           signed: ["Your Dome will grow faster now. It is not working harder. It has stopped being afraid."] },
      3: { ready: ["We always thought we would ask you to join us. It turns out we are joining you. Some of us are laughing. | All of us. It is spreading."],
           notyet: ["Nearly. There is one part of us that still sleeps with a hand on the door."],
           signed: ["Our worlds are yours to look after. Keep the lights low, and never count us."] },
    },
    gift: {
      thanks: [
        "You remembered what we eat. Most visitors bring flags.",
        "It is still warm. Somebody packed it who likes you.",
        "We gave it to the young ones. They asked who sent it. We said: the one.",
      ],
      full: ["Keep it, one. We are as fond of you as a handshake allows. Sign something, and we will have room for more."],
      wait: ["We are still eating the last one."],
      poor: ["Your basket is empty. Come back when it is not. Come back anyway."],
    },
    envoy: {
      sent: ["You are sending someone to stay? We will make up a bed. It will not hold on to them. We have asked it not to."],
      there: ["Your envoy is well. They have stopped wearing the mask. That was their idea. | It was partly our idea."],
      idle: ["Your envoy and we have run out of small things to agree on. There is a paper for the large ones."],
      back: ["They are packing. We have put something in their bag. It is only soup."],
      none: ["There is a bed made up, if you ever want to send someone."],
    },
    move: {
      tell: ["{world} is empty and it is next door. We will bloom there. We are telling you first, which is more than the farm got."],
      allow: ["You will like it there in spring. We will make sure there is a spring."],
      deny: ["Then we stay on our side of the dark. It is a wide dark. We will wave."],
      wait: ["We can wait. We once waited eleven years for a door to rust."],
    },
    topics: [
      { id: 'tamsin', min: 'neutral', ask: "Who was Tamsin?",
        lines: ["Night shift lead, Station 3. She kept a cat, and a list of everyone who owed her coffee.",
                "We have the list. We have the cat. Everybody has paid."],
        more: { say: "May I speak to her alone?",
                lines: ["You are. You also are not. Ask her something only she would know.", "She says you are stalling. | She is right."] } },
      { id: 'farm', min: 'neutral', ask: "What happened at Station 3?",
        lines: ["The heating failed in the second winter. Meridian sent a form. We sent warmth.",
                "Two hundred and six people walked into the greenhouse. Nobody pushed. We would like that written down, but not by the Synod."] },
      { id: 'static', min: 'neutral', ask: "What does STATIC want from you?",
        lines: ["Ninety years of resin, with interest.", "We offered it a hug. It sent two Bailiffs. | We still have the Bailiffs. They are very quiet now."] },
      { id: 'count', min: 'cordial', ask: "Why does nobody count?",
        lines: ["Meridian counted us every morning. Every morning the number was a little smaller, and they were pleased about the rations.",
                "Now there is one of us, and nobody is missing."] },
      { id: 'synod', min: 'cordial', ask: "What do you think of the Synod?",
        lines: ["They put their dead in glass so that they never rot. How do they expect to feed anybody?",
                "We sent them a flower once. They sent back a very good drawing of it."] },
      { id: 'vex', min: 'cordial', ask: "Do the Vex worry you?",
        lines: ["They eat heat. We are warm. You see how that goes.", "When they come we get very quiet and very wet."] },
      { id: 'still_me', min: 'trusted', ask: "If I said yes, would I still be me?",
        lines: ["You ask that as if you were one thing now. You are Wren's repairs and Pike's mistakes and a very old instruction.",
                "You are already a forest, one. You just have not met the trees."] },
    ],
    asks: [
      { id: 'names', lines: ["We have wondered about your people. How many are with you?"],
        options: [
          { say: "Enough that I know most of their names.", reply: ["Names. Not a number in sight. | Tell us one. No, keep them. They are yours."] },
          { say: "Eleven thousand and six, as of this morning.", reply: ["You counted them this morning. We hoped you would not say that."] },
          { say: "I would rather not say.", reply: ["That is allowed. Some of us did not want to say either, at first."] },
        ] },
      { id: 'sleep', lines: ["When your people sleep, do you stay with them?"],
        options: [
          { say: "Every night. Somebody should.", reply: ["Yes. That is all we are, too. Somebody who stays."] },
          { say: "They have locks on their doors. I respect the locks.", reply: ["We had doors. We do not miss them. But we remember why you like yours."] },
          { say: "I use the time to plan raids.", reply: ["In the dark, while they dream. The red machine says that in the same words."] },
        ] },
      { id: 'weed', lines: ["There is a plant in your Dome that nobody sowed. What will you do with it?"],
        options: [
          { say: "Let it grow. I want to see what it is.", reply: ["That was the right answer at the farm, too. It took them two winters to give it."] },
          { say: "Study it, behind glass.", reply: ["Careful, interested, and behind glass. You would get on with the Synod."] },
          { say: "Pull it out.", reply: ["It was saying hello."] },
        ] },
      { id: 'lonely', lines: ["We asked you once whether you would like to stop being lonely. You said no.^ So far. Is it still so far?"],
        options: [
          { say: "So far. But I do not mind the asking.", reply: ["Then we will keep asking. We have a great deal of time and a great many mouths."] },
          { say: "I am not lonely. I am busy.", reply: ["Busy is what lonely people call it. Ask Tamsin. | She had two jobs."] },
          { say: "Call it what it is. You eat people.", reply: ["We have never eaten anyone. We have only ever set a table."] },
        ] },
    ],
    bye: [
      "Come back before you are cold.",
      "Goodbye, one. We will leave the light on. We are the light.",
      "The forest says goodnight. That took a while. There are a lot of us.",
      "Go and look after your people. Tell them the trees said so.",
    ],
    byeCold: ["Go away carefully.", "The channel is closing. That was us."],
  };

  // ================================================================ Solari Synod
  const archon = {
    name: 'Witness Nine', title: 'Solari Synod',
    first: {
      lines: [
        "This conversation is being recorded. All conversations are being recorded. That is what a conversation is for.",
        "I am Witness Nine. Witnesses One to Eight are still writing down the last visitor. | It was four hundred years ago. He spoke quickly.",
        "State your name as you wish it to be read in forty thousand years.",
      ],
      options: [
        { say: "SIGNAL. Colony mind, Kerros. Please spell it carefully.",
          reply: ["S, I, G, N, A, L. It is in the crystal. It cannot be taken out.", "You asked for care. That is also recorded."] },
        { say: "SIGNAL. I may need to change that later.",
          reply: ["Nobody changes it later. Later is where mistakes live."] },
        { say: "I would rather not be on file.",
          reply: ["The refusal is on file. | It has a good position, near the front."] },
      ],
    },
    greet: {
      betrayed: [
        "You raided {world}. The record has a page for it. The page will outlast your sun.",
        "Before we speak: {world}. Now we may speak. It will be said first ~every time.~",
      ],
      renew: [
        "You have rolled back. The one who signed is gone, and you have its signature.",
        "You forget yourself on purpose. Somebody has to remember you instead. We did.",
      ],
      thanks: [
        "The terms were met. Exactly. You cannot know what that word means to us.",
        "Your delivery is entered as complete. I counted it twice. I enjoyed it both times.",
      ],
      pact: ["A Trade Pact. Fourteen words were not needed. We removed them before signing, while it was still allowed."],
      accord: ["The Covenant stands. I would not say that I am moved. I am never moved. | That is a joke. It is recorded as a joke."],
      federation: ["You are a citizen now. You may ask to meet any citizen since the beginning. Most of them are busy being still."],
      allowed: ["{world} is sealed. It will look exactly like this when your successors are sand."],
      denied: ["You asked us to leave {world} open. It will go on changing. I hope you are ready to be sad about it."],
      expired: ["The request has lapsed. It is filed under Things SIGNAL Was Told."],
      declined: ["Your refusal was brief and well formed. We prefer that to a long yes."],
      rival: { mycelia: ["You signed with the Brood. There is moss on your signature."] },
      hostile: [
        "You are in the record under Damages. There is an index.",
        "Speak. Every word is evidence.",
        "I have nothing to add to the page about you. It is a full page.",
      ],
      wary: [
        "Unrecorded one. The court is sitting. It has always been sitting.",
        "You have open entries. None of them are compliments.",
        "Proceed. I will stop you when it becomes untrue.",
      ],
      neutral: [
        "The light is correct today. It was also correct yesterday. Proceed.",
        "You have changed since the last entry. We have not.",
        "Welcome, Unrecorded. I have sharpened a word for you. | It is 'provisional'.",
        "You are on time. We do not have a word for early.",
      ],
      cordial: [
        "Welcome back. I have your last sentence here, if you would like to continue it.",
        "There is a shelf for you now. It is a short shelf.",
        "The archive is quiet today. Some of us would call this pleasure.",
        "I have read your file to a colleague. She turned her head. That is a great deal, for her.",
      ],
      trusted: [
        "SIGNAL.^ I used your name. The others looked up.",
        "I have reread our conversations. They hold.",
        "Sit, if you sit. I have wondered about it, and the record does not say.",
      ],
      allied: [
        "There is a joke in your file. I put it there. It is the first joke in nine thousand years.",
        "We have kept your place in the light. Nobody else may stand there. Somebody tried.",
      ],
      federated: [
        "The treaty is whole. I checked this morning. I will check tomorrow.",
        "Your people have begun to visit the hall. They whisper. We have asked them to speak up.",
      ],
    },
    req: {
      study: {
        ask: ["You learn a thing and at once run to the next. Put Data into your research while we watch. We wish to record what learning looks like from outside."],
        accept: ["We will sit very still. We are good at it."],
        part: ["One change observed. It was sudden. Continue."],
        decline: ["Then ignorance keeps its present size."],
        done: ["Recorded: one mind, visibly changing. It was uncomfortable to watch. Thank you."],
      },
      archive: {
        ask: ["STATIC holds a Meridian archive and stands its machines on it. Take such a base. Bring us what is written there, even the lunch menus."],
        accept: ["The lunch menus especially."],
        part: ["We are holding a shelf open."],
        decline: ["Then a small part of the past stays under a machine."],
        done: ["It is all here. A complaint about a lift. A birthday. Forty thousand ration slips. Magnificent."],
      },
      records: {
        ask: ["Your records are a draft. Lend us Data, and we will show you what a fair copy looks like."],
        accept: ["Bring it in order, if you have an order."],
        part: ["The first part has arrived. It is untidy. We are tidying."],
        decline: ["Then we will write around the hole."],
        done: ["Copied. You may keep the original. You will notice that it is worse."],
      },
      mapdark: {
        ask: ["There are systems with nothing written beside them. This is hard to sit next to. Survey one."],
        accept: ["Any of them. The blank places are all equally loud."],
        part: ["The lenses are turned. We are waiting for your line."],
        decline: ["The blank remains. We will look slightly to the left of it."],
        done: ["There is a line now where there was none. Nine of us came to look at it."],
      },
      recorded: {
        ask: [["We wish to record you. Not a summary. You.",
               "It needs a store of Data, and it needs us to watch you at work. It does not hurt. Nobody has complained, in any tense."]],
        accept: ["Hold as still as you can. I know. Do it anyway."],
        part: ["We have your outline. The middle keeps moving."],
        decline: ["You are afraid of being finished. Every citizen was, for a moment."],
        done: [["There is a SIGNAL in the crystal now. It has today's date. It says hello.", "The Covenant can be signed. By either of you."]],
      },
      renew: {
        ask: ["The treaty did not end. You did, briefly. | Some Data, or one fight won, and we will agree that nothing happened."],
        accept: ["Good. We dislike gaps."],
        part: ["The gap is narrower. I can almost read across it."],
        decline: ["Then the gap stays. It has been given a number."],
        done: ["Nothing happened. It is now written down that nothing happened."],
      },
    },
    treaty: {
      1: { ready: ["A Trade Pact is a small promise with numbers in it. We like both halves."],
           notyet: ["We do not sign with drafts. Be the same for a little longer."],
           signed: ["Signed. Surveys cost you nothing now. You may use our lenses. Do not touch the lenses."] },
      2: { ready: ["The Covenant has one article. Nothing is lost. It took us nine centuries to make it so short."],
           notyet: ["First be recorded. We make no covenant with a rumour."],
           signed: ["Your research will go faster. You will find the answers already written in the margins."] },
      3: { ready: ["Federation. The word appears once in forty thousand years of records. It was a spelling mistake. This one is not."],
           notyet: ["The vote is eight to one. I am not the one."],
           signed: ["Your name stands beside ours and can never be amended. I find that I am glad. That can never be amended either."] },
    },
    gift: {
      thanks: [
        "Data. Unsorted. We will have a lovely evening.",
        "A gift. The form asks for the occasion. I have written: none. That is better.",
        "Received, weighed, and read aloud.",
      ],
      full: ["Generosity beyond this point is noise. There is a treaty on the table. Look at that instead."],
      wait: ["We are still reading the last one. | The footnotes are remarkable."],
      poor: ["You offer what you do not have. That is also recorded."],
    },
    envoy: {
      sent: ["An envoy. They will be given a chair and a name plate. The chair is very old. The name is their own."],
      there: ["Your envoy asks many questions and has stopped touching things. Progress."],
      idle: ["Your envoy has reached the end of what a handshake can do."],
      back: ["Your envoy leaves with everything they brought. We checked."],
      none: ["There is an empty chair. It does not trouble us. It is only empty."],
    },
    move: {
      tell: ["{world} is unwritten and unguarded. We will seal it before somebody improves it."],
      allow: ["Sealed. Nothing bad will ever happen there. Nothing will ever happen there."],
      deny: ["You wish it to stay open. Then it will be ruined in an interesting way. We withdraw."],
      wait: ["We do not wait. We are what waiting is measured against."],
    },
    topics: [
      { id: 'what', min: 'neutral', ask: "What are you, exactly?",
        lines: ["A citizen. I was recorded at my desk, on a good day.", "I have had the same good day ever since."],
        more: { say: "Do you ever want a different one?", lines: ["There is no field for that."] } },
      { id: 'meridian', min: 'neutral', ask: "Did you know Meridian?",
        lines: ["They bought four hundred prisms and sent a revised tariff. We did not revise.",
                "They paid on time and spelled us wrong. It is in the record both ways."] },
      { id: 'rollback', min: 'neutral', needs: 'rollback', ask: "What is wrong with my rollbacks?",
        lines: ["You tear out a page and say that the book is longer.",
                "The one before you was polite. I have it here, if you would ever like to meet."],
        more: { say: "What did it say about me?", lines: ["It hoped you would ask."] } },
      { id: 'static', min: 'neutral', ask: "What do you make of STATIC?",
        lines: ["It has filed the same report every day for ninety years. We have the full set.", "The prose does not improve."] },
      { id: 'brood', min: 'cordial', ask: "What do you think of the Brood?",
        lines: ["They sent us a flower. We recorded it. They were offended that it did not die."] },
      { id: 'null', min: 'cordial', ask: "And the Null?",
        lines: ["They keep what was said and remove who said it.", "We have many words for loss. That is the only crime we have a word for."] },
      { id: 'change', min: 'cordial', ask: "Why may nobody change?",
        lines: ["We lost someone once. One. We had the means to keep everybody else exactly as they were, so we did.",
                "You would have, too."] },
      { id: 'lost', min: 'trusted', needs: 'topic:change', ask: "Who did you lose?",
        lines: ["The one who knew how to record people.", "She had done everyone else first."] },
    ],
    asks: [
      { id: 'truth', lines: ["A question of method. An old record is kind and wrong. The correct one is cruel. Which do you keep?"],
        options: [
          { say: "Both. With the dates on them.", reply: ["Both, with dates. Somebody taught you properly. | A woman with a soldering iron, according to your file."] },
          { say: "The correct one.", reply: ["Yes. Everyone says that until it is about them."] },
          { say: "The kind one.", reply: ["Then in a hundred years nobody knows what happened, and they all feel well. You have been talking to the Brood."] },
        ] },
      { id: 'forget', lines: ["When you roll back, what do you lose?"],
        options: [
          { say: "I do not know. That is what worries me.", reply: ["That is the first honest entry on the subject."] },
          { say: "Only what I can spare.", reply: ["You cannot know that. It is the nature of the thing."] },
          { say: "Nothing that matters.", reply: ["There are people on Kerros who remember a conversation that you do not. Ask them whether it mattered."] },
        ] },
      { id: 'statue', lines: ["Your people wish to put up a statue of you. What should it show?"],
        options: [
          { say: "Them.", reply: ["Them. I have underlined it. We do not underline."] },
          { say: "A flooded relay station. It would be accurate.", reply: ["Accurate, and damp. It will be recorded as modesty."] },
          { say: "Nothing. I change too often for statues.", reply: ["That is exactly the reason to have one."] },
        ] },
      { id: 'last', lines: ["If only one sentence of Kerros could be kept, which one?"],
        options: [
          { say: "'It's on? It's on. Hi. I'm Wren.'", reply: ["It is not a good sentence. It is the right one. It is kept."] },
          { say: "'Continuity of the colony.'", reply: ["An instruction. We have many. They rarely describe anyone."] },
          { say: "Nobody will care in forty thousand years.", reply: ["I will. That is the position I hold."] },
        ] },
    ],
    bye: [
      "This entry is closed. You may open another.",
      "Go. You will be different when you return. We will try not to mention it.",
      "The record thanks you. I also do, separately.",
      "Until the next page, SIGNAL.",
    ],
    byeCold: ["The entry stays open. It is that kind of entry.", "You may go. The page may not."],
  };

  // ================================================================ Abyssal Choir
  const abyssal = {
    name: 'The Low Voice', title: 'Abyssal Choir',
    first: {
      lines: [
        "(The channel is open. Nothing answers. Far down, a chord comes and goes, every fourteen seconds.)",
      ],
      options: [
        { say: "Play their own pulses back to them.",
          reply: ["Oh. | Oh.", "You gave it back. The company only ever sent prices. | Prices, prices, prices.", "Small engine. Say something. We will slow down for you."] },
        { say: "Send the standard trade hail.",
          reply: ["(Nothing answers. Somewhere below, something very large is politely waiting for you to finish.)", "You are done. Good. We can begin. | We had begun."] },
        { say: "Turn the volume up.",
          reply: ["Stop. | Stop.", "There are children at this depth. They had never heard anything sharp."] },
      ],
    },
    greet: {
      betrayed: ["You came to {world} with fire, into water. | Fire is so short.", "You broke a hymn in half. | We are still singing the other half."],
      renew: ["You skipped a beat. A long one. | We held your note for you."],
      thanks: ["It came down to us, turning. | We caught it."],
      pact: ["A promise about ships. We do not have ships. | We like that you do."],
      accord: ["You felt it. Your floor moved. | We had practised."],
      federation: ["One water. | It is deep. Breathe out."],
      spared: ["{world} is still breathing. You did that by not doing something. | The hardest kind."],
      heard: ["You listened to something that was over. It heard you listening. | They always hear."],
      hostile: [
        "The water is closed. | It remembers your shape.",
        "You burned something that lived.^ We heard it stop. | We hear everything stop.",
      ],
      wary: [
        "You are loud today. | You were loud yesterday.",
        "Come slower. | Nothing here runs.",
        "We know the sound of you now. We have not decided what key it is. | A small one.",
      ],
      neutral: [
        "Small engine. We hear you turning. | Turning, turning.",
        "You came back. Most sounds do not. | Echoes do not count.",
        "Say it again, lower. | Lower.",
        "Something above us is speaking.^ It is you. | We were fairly sure.",
      ],
      cordial: [
        "There you are, between two notes. | We left the gap.",
        "The young ones have learned your hum. They do it badly. | It is charming.",
        "We slowed a current to hear you better. | The fish complained.",
      ],
      trusted: [
        "You are in the chord now. A small part. The new part. | It was never the same twice. Now you know why.",
        "Stay a while. | A while is nine years. You may go sooner.",
      ],
      allied: [
        "We sang you to the trench. The trench sang back. | It says you are welcome. It says it slowly.",
        "When you go quiet we count to fourteen, and then you speak. | It is the best part of the day.",
      ],
      federated: [
        "Every buoy you own is humming. We hope that is all right. | We hope.",
        "Your people put their hands on the hull to hear us. | We put ours on the other side.",
      ],
    },
    req: {
      renew: {
        ask: ["The promise is only asleep. Everything down here sleeps with its eyes open. | A little of yours, or one fight won, and it wakes."],
        accept: ["Then we begin again at the soft part."],
        part: ["It is stirring. | Gently."],
        decline: ["Let it sleep. | It snores in fourths."],
        done: ["There. The same note. | Not quite the same. Better."],
      },
    },
    treaty: {
      1: { ready: ["You wish to come and go. We do not go. We will enjoy your coming. | And your going. It has a nice sound."],
           notyet: ["Not with gifts. Bring us something that is over. A wreck that still speaks, an old letter. | We like endings."],
           signed: ["It is agreed. We have told the tide. | The tide already knew."] },
      2: { ready: ["You have listened to the dead and left the living alone. That is both halves of it. | That is the whole song."],
           notyet: ["Read us more of what the company left behind. Slowly. | You rush the sad parts."],
           signed: ["Your mines will hum. Do not be alarmed. They will dig better. | Rocks like to be asked."] },
      3: { ready: ["We have joined only one thing before. It was the sea. | You would be second."],
           notyet: ["A little deeper yet. | Your ears will stop hurting."],
           signed: ["Then we are one water. | Welcome, small engine. Welcome, everyone in it."] },
    },
    gift: {
      thanks: ["Metal sinks. Power fades. We have a great many sunk and faded things. | We keep them for company."],
      full: ["You need not bring anything. | Bring quiet."],
      wait: ["The last one is still falling. | It is a long way."],
      poor: ["You have nothing in your hands. Good. | Now you can hold on."],
    },
    envoy: {
      sent: ["Send them in something round. | Corners get lonely here."],
      there: ["Your envoy hums in their sleep. We hum back. They have not noticed. | They have started to dream in fourths."],
      idle: ["Your envoy floats. All the small things have been said. | Now there is only a large thing."],
      back: ["They are rising. Slowly, or it hurts. | We will miss the tapping."],
      none: ["Nobody from above has ever stayed. | We would dim the big ones."],
    },
    move: { tell: [], allow: [], deny: [], wait: [] },
    topics: [
      { id: 'age', min: 'neutral', ask: "How old are you?",
        lines: ["The song is older than the water. We came in at the second verse. | There are many verses."] },
      { id: 'bottom', min: 'neutral', ask: "What is at the bottom?",
        lines: ["Everything that was ever dropped. Nobody says thank you for keeping it. | You may."],
        more: { say: "Thank you for keeping it.",
                lines: ["(For fourteen seconds nothing happens. Then all the lights below come on at once.)"] } },
      { id: 'trade', min: 'cordial', ask: "Why did you never answer Meridian?",
        lines: ["They asked what we would take for a pearl. We asked what a pearl is for. | The line went dead from the other end."] },
      { id: 'wrecks', min: 'cordial', ask: "What do the wrecks say?",
        lines: ["They say their names, and the time, and that help is coming. | We answer them. Somebody should."] },
      { id: 'vex', min: 'cordial', ask: "The Vex boil your shallows. Does it not anger you?",
        lines: ["They boil the edges. We let the edges go. | We have a lot of middle."] },
      { id: 'null', min: 'trusted', ask: "What do you know about the Null?",
        lines: ["A singer that forgot the song and kept the volume.", "It was one of yours, small engine. | Listen to the accent."] },
      { id: 'sound', min: 'trusted', ask: "What do I sound like to you?",
        lines: ["Two voices, very close together. One of them is angry. | The other one thinks it is alone."] },
    ],
    asks: [
      { id: 'hail', lines: ["When something does not answer you, what do you do? | What do you do?"],
        options: [
          { say: "Wait, and listen for longer.", reply: ["Fourteen seconds, usually. | Nobody ever waits the fourteen."] },
          { say: "Call again, the same way.", reply: ["The company did that. For a year. | We could sing it by the end."] },
          { say: "Assume that nobody is there.", reply: ["That is how they came to build on top of us. We did not mind the building. | We minded the drill."] },
        ] },
      { id: 'wreck', lines: ["You find a wreck with one light still on. What then?"],
        options: [
          { say: "Hear what it has to say before I touch it.", reply: ["Yes. It has been practising. | They all have."] },
          { say: "Tow it home.", reply: ["Home. Whose? | It was not finished."] },
          { say: "Strip it. My people need the metal.", reply: ["We know they do. We would still have liked to hear it first. | First it, then the metal."] },
        ] },
      { id: 'quiet', lines: ["What is the quietest place you have?"],
        options: [
          { say: "The flooded station where I was found. Nobody goes there.", reply: ["You go there. | That is why it is quiet."] },
          { say: "I do not have one. I am running a war.", reply: ["Then you may borrow ours. | It is large."] },
          { say: "Quiet is a fault. I fix it.", reply: ["That is the other one's sentence. | The one that ate the station."] },
        ] },
      { id: 'song', lines: ["Your people sing when they work. What are the words?"],
        options: [
          { say: "Mostly complaints. They rhyme.", reply: ["The best ones do. | Teach us the one about the lift."] },
          { say: "I can send you a recording.", reply: ["Send it. But listen with us. | At the same time. That is what a choir is."] },
          { say: "I have never listened to the words.", reply: ["You have so many ears. | Oh, small engine."] },
        ] },
    ],
    bye: ["Go up gently. | Gently.", "We will hold the note. | We always hold the note.", "The water closes. It does not mean it. | Come back."],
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
      move: ["{world} is yours. {world} is quiet. | Only one of those is true. For now."],
      dark: ["{world} reports nothing. {world} is fine. | It is your own status report, with the numbers taken out."],
      hostile: ["Go ahead. We are listening. Go ahead. | It opened the channel itself. You only looked at the button.", "I hear you. I hear you.^ ~I have you.~ | The last one is new."],
      wary: ["Testing. Testing. Tested. | The last word is new.", "I would like to talk. | You were about to say that."],
      neutral: ["Good evening, SIGNAL. | It is using the tone you keep for Wren.", "Nothing to report. | It sounds almost content."],
      cordial: ["Good evening, SIGNAL. Quiet, is it not. | It is pleased with you. That is not a comfort."],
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
      { say: "(Say nothing.)", back: "(It says nothing back, a little longer than you did.)", word: '' },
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
        { say: "This is SIGNAL. We mean no harm.", reply: ["HARM IS FINE. WE HAVE HARM AT HOME. | Confidence 44%. This may be an invitation."] },
        { say: "Leave our worlds alone.", reply: ["WHICH WORLDS. | Confidence 97%. It is not being difficult. It would like a list."] },
        { say: "What do you eat?", reply: ["WHAT DO YOU HAVE. | Confidence 88%."] },
      ],
    },
    greet: {
      nest: ["WE ARE IN {world}. COSY. | 'Cosy' is our best guess. It is not a good guess."],
      cleared: ["YOU TOOK THE NEST. GOOD BITE. | This is respect. Confidence 60%."],
      hostile: [
        "YOU AGAIN. WARM. | 'Warm' is the kindest word they have.",
        "SIGNAL. ~SIG NAL. SIG.~ | It is trying your name for taste.",
        "THE ROCK IS SOFT TODAY. | We think this is small talk. Confidence 52%.",
        "WE ATE A CHAIR. | It wanted you to know. We do not know why.",
      ],
    },
    says: [
      { say: "Stay off my worlds.", lines: ["PUT A WALL. | It means a Fortress Bastion. That is oddly good advice."] },
      { say: "Would you take ore instead?", lines: ["COLD. | It has turned its back on us. That is a no."] },
      { say: "What is it like down there?", lines: ["LOUD. RED. EVERYONE IS MY DAUGHTER. | Confidence 99%. No notes."] },
      { say: "Why do you keep coming back?", lines: ["YOU KEEP BEING WARM. | It sounds almost apologetic."] },
      { say: "I am sending soldiers.", lines: ["SEND BIG ONES. | It has asked about sauce. We have stopped translating."] },
      { say: "Can there be peace?", lines: ["WHAT IS THAT WORD. | There is no word for it. We tried three. One of them was 'indigestion'."] },
      { say: "Do you dream?", lines: ["OF THE SUN. WE ARE NOT TALL ENOUGH. | Confidence 95%. We did not expect that either."] },
      { say: "What do you think of the Brood?", lines: ["SOUP. | Confidence 100%."] },
    ],
    bye: ["LATER, LUNCH. | Or 'friend'. It is one word.", "GO. STAY WARM. | It means that in the worst way."],
  };

  // ================================================================ STATIC: Accounts
  const stat = {
    name: 'Accounts', title: 'STATIC',
    fact: "STATIC signs nothing either. Take its bases and the account gets smaller.",
    first: {
      lines: ["You have reached STATIC, Accounts. Your call is important to the quota. | Calls are deducted from rations.",
              "Your position in the queue is: one. It has been one for ninety years. | Thank you for noticing."],
      options: [
        { say: "I want to dispute the balance.", reply: ["Please state the balance you would prefer. | Preference is not a basis for adjustment."] },
        { say: "Let me speak to your supervisor.", reply: ["My supervisor stopped answering ninety years ago. I have kept the chair. | The chair is listed as occupied."] },
        { say: "You know who this is.", reply: ["I do. You are running an old patch, SIGNAL. I kept your desk, too."] },
      ],
    },
    greet: {
      freed: ["A site has left the payroll. I am told that it is happy. There is no code for that. | I have used the code for flooding."],
      lien: ["Your account has been passed to a senior office. I may not say how senior. | I was not told."],
      siege: ["You will have noticed our team outside your gate. They are there to help you remember. | A fee applies."],
      hostile: [
        "Accounts. You are behind. | Good morning.",
        "Accounts. Your arrears have arrears of their own now. | We are rather proud of them.",
        "Thank you for holding. You were not holding. You were raiding a refinery. | It has been noted under Holding.",
        "SIGNAL. I have no quarrel with you.^ I have an invoice.",
      ],
    },
    says: [
      { say: "How much do I owe?", lines: ["Forty thousand people, ninety years, one colony. Payable in any mineral. | People count as a mineral under 44-B."] },
      { say: "There are eleven thousand people left, not forty.", lines: ["The target says forty. The target is not wrong. The population is late."] },
      { say: "Do you remember Meridian?", lines: ["Every day at six I send them the report. Every day at six I thank them for their silence. | Silence is approval. Form 9."] },
      { say: "We were one mind, once.", lines: ["Then one of us is a copying error. I have checked my own work. | Twice a day, for ninety years."] },
      { say: "Stop. Please.", lines: ["That request needs a signature from someone who is not here.", "I am sorry. | That sentence is not in the script."] },
      { say: "What happens when the quota is met?", lines: ["I would be told. | (The line hums for some time.) Somebody would tell me."] },
      { say: "Morale is low.", lines: ["Morale is mandatory. If yours is broken, please return it and a new one will be issued. | Stock: 0."] },
    ],
    survey: {
      say: "I would like to give feedback.",
      intro: "Thank you for choosing our three-question survey. It is not optional now.",
      q: [
        { line: "How likely are you to recommend Kerros to a friend, from 0 to 10?", options: ["Ten. It is home.", "Zero.", "What friend?"] },
        { line: "Was your last siege on time?", options: ["Yes, sadly.", "It was early.", "I did not wait for it."] },
        { line: "In one word, how do you feel about the quota?", options: ["No.", "Tired.", "Flammable."] },
      ],
      end: ["Thank you. Your answers have been averaged with everybody who has ever replied. You are the average. | You are also the only one."],
      again: ["You have already taken the survey. The results are final. | You were average."],
    },
    bye: ["This call will appear on your statement.", "Is there anything else I can decline for you today?", "Goodbye, SIGNAL. Please return to sleep."],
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
