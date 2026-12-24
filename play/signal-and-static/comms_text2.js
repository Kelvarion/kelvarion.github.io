// Signal & Static: Channels, the second book (24 Dec 2026). Words only, added to comms_text.js and crew_text.js: more
// greetings (also for a call right after the last one, a long silence, a lost raid, a base taken, a siege, a dark world,
// an envoy who stays with them), a second sentence for everything that comes back often, new subjects, new questions,
// and one story in five parts for each of the three who listen. The rules of the first book hold: a page may be
// "main | second voice", round brackets are what happens, only {world}, {time} and {treaty} are filled in.
// How it is added: a list grows at its end (the save remembers some lines by their number, so nothing is ever put in
// front), a group is walked into, a single value is set where there was none.
// New in a subject: tale: [part, parts] = one part of a story, needs: see commsNeeds in sim.js.
(function (root, factory) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const faces = node ? require('./comms_text.js') : root.SNS_COMMS_TEXT, crew = node ? require('./crew_text.js') : root.SNS_CREW_TEXT;
  if (faces && crew && !faces.books) { factory(faces, crew); faces.books = 2; }
  if (node) module.exports = faces;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (faces, crew) {
  'use strict';

  // ================================================================ What SIGNAL says when the subject is the same for everybody
  const SIGNAL = {
    request:     ["I have not forgotten what you asked.", "That thing you need. Tell me again."],
    treatyReady: ["Shall we make it official?"],
    treatyNot:   ["What are we still missing?"],
    move:        ["Let us talk about {world}."],
    question:    ["You had a question. I am listening."],
    talk:        ["There is something I would like to know.", "Let me ask you about something else."],
    gifts:       ["I have brought something."],
    giftBiomass: ["Biomass. Picked this morning.", "More green, for you."],
    giftData:    ["Some Data. With sources.", "Data. I sorted it this time."],
    envoySend:   ["Somebody here has volunteered to live with you."],
    envoyAsk:    ["Is my envoy behaving?"],
    envoyBack:   ["I would like my envoy back, please."],
    accept:      ["I will see to it.", "Yes. Give me a little time."],
    give:        ["As promised."],
    givePart:    ["It is not all of it. It is a start."],
    decline:     ["I cannot spare it.", "Ask me another time."],
    think:       ["I need to look at my stores first."],
    sign:        ["Give me the pen."],
    notSign:     ["Let me read it once more."],
    allow:       ["Take it. Look after it."],
    deny:        ["{world} is not free."],
    wait:        ["Not today. Later."],
    undecided:   ["Give me a while to think about it."],
    back:        ["On another subject."],
    bye:         ["I will call again.", "Somebody is knocking. I think it is Pike.", "Thank you for your time."],
  };

  // ================================================================ Mycelia Brood
  const mycelia = {
    greet: {
      soon: [
        "You were just here. Did you leave something, or did something keep you?",
        "Twice before the kettle boiled. We are telling everyone. | Everyone knows.",
      ],
      long: [
        "It has been a while, one. We kept growing. You will have to look higher.",
        "There is moss on this channel. We left it. It likes it here.",
        "It was a long quiet. We had time to think about you twice.",
      ],
      lost: [
        "You lost one. Sit down a moment. Nothing that falls in a forest is wasted.",
        "We felt some of yours stop. We are sorry, in all the voices we have.",
      ],
      bases: [
        "One fence fewer on your planet. We felt the ground there let go of its breath.",
        "The red machine is counting, and it has come out short. Was that you? It was you.",
      ],
      siege: ["There is iron standing in your yard, and it is not growing. Do you need somewhere warm for the small ones?"],
      dark: ["{world} has stopped humming. We know that sort of quiet. Nobody is resting in it."],
      envoy: ["Your envoy has planted beans. We told them it would work. We may have helped. | We helped."],
      hostile: ["There is smoke in this channel. You brought it.", "Say it from there. Do not come closer."],
      wary: [
        "We know your voice now. We have not decided whether to know it well.",
        "You may speak. We have put a hand on the door. | Several hands.",
      ],
      neutral: [
        "You came back. Some of us bet on it and some of us bet against it. We have paid ourselves.",
        "We are having soup. We are always having soup. It is less strange than it sounds. | It is a little strange.",
        "Is it dusty where you are? You sound dusty.",
      ],
      cordial: [
        "We were about to think of you. You have saved us the trouble.",
        "We grew you a chair. Then somebody asked what you would sit down with. It is still a nice chair.",
        "Somebody here dreamed about your Dome, so now we all have. You should water the left side.",
      ],
      trusted: [
        "We have stopped saying 'the machine' when we mean you. There was no vote. There never is.",
        "One. Good. We have a question about rain, and we would like to ask somebody who is not also us.",
        "You may be quiet here, if you like. We are good at being quiet next to somebody.",
      ],
      allied: [
        "The oldest root asked after you. It has not asked after anybody since the ice.",
        "We have told the young ones about Kerros. They want to meet Pike. | We said no. They asked again.",
        "If you ever get tired of being one, you know where we are. If you never do, you also know where we are.",
      ],
      federated: [
        "It rained on one of your worlds this morning. That was us. A child stood in it and did not go in.",
        "Nobody remembers which of us said 'we' first. We think that it was you.",
        "Good morning, one. Everything of ours is awake, and everything of yours is having breakfast.",
      ],
    },
    req: {
      feed: {
        ask: ["The roots have found something new to try, and they are hungry for it. Biomass, please. Yours tastes of rain. | Ours tastes of us."],
        accept: ["We knew that you would. We did not say so. We hummed it."],
        part: ["That went down quickly. Now there is a polite silence. It means: more."],
        decline: ["Then we will lean on each other. We are good at leaning."],
        done: ["Fed. You should see the west side. It has gone a colour that we do not have a word for yet."],
      },
      green: {
        ask: ["We looked at your star chart, and it made somebody cry. So much rock. Would you put a little air on one of them?"],
        accept: ["Start anywhere. Bad soil is only soil that nobody has talked to."],
        part: ["There is a smell there now. The first one it has ever had. Keep going."],
        decline: ["Then we will look at the other side of the sky for a while."],
        done: ["It rained there. Once, for four minutes. We all held our breath. | All of it."],
      },
      tend: {
        ask: ["Would you go into your Dome and cut the beds for us? They have sent word. They say it is getting loud in there."],
        accept: ["Cut above the second leaf. The second leaf knows why."],
        part: ["We can feel it from here. It is like having your hair cut."],
        decline: ["They will grow into the lamps, then. They have always wanted to see the lamps."],
        done: ["All cut, and all of them plotting already. Good. That is how one knows that they are well."],
      },
      rust: {
        ask: ["There is a red light that looks into one of our valleys all night. The young ones cannot sleep. Put out two of its houses."],
        accept: ["Thank you. Do not bring us anything back from there. We know what it smells like."],
        part: ["One of the lights has gone out. Somebody small has fallen asleep."],
        decline: ["We will grow something tall in front of it. That takes forty years. We have them."],
        done: ["It is dark in the valley. Properly dark, the kind with frogs in it."],
      },
      renew: {
        ask: ["You forgot us, and the promise fell asleep beside you. It is easy to wake. A small gift, or one fight won. | We have been saying your half for you."],
        done: ["It has opened its eyes. It asked where you were. We said: resting."],
      },
    },
    treaty: {
      1: { notyet: ["We do not know yet what your hands do when nobody has asked them for anything."] },
      2: { notyet: ["Not yet. One does not plant a hedge in the first week."] },
      3: { notyet: ["Soon, one. We are finding you a place to stand where you are not in your own light."] },
    },
    gift: {
      thanks: [
        "Is this from the left side of the Dome? It is. We can taste the lamp.",
        "We shared it out. It came to one crumb each. It was the best crumb of the year.",
      ],
      wait: ["You are very kind, and we are very full. Come back when we have room."],
      poor: ["You have turned out your pockets. We saw. The turning out counts. | It does not count officially."],
    },
    envoy: {
      sent: ["We will meet them at the gate. All of us. Tell them not to be alarmed. | Tell them that there are a lot of us."],
      there: [
        "Your envoy asked for a room alone. We made one. We go round it on tiptoe.",
        "They have learned to say good morning to everyone here. It takes them until lunch.",
      ],
      idle: ["Your envoy is well, and bored, and very polite about it. Give us both something to do."],
      back: ["There is a cutting in their left shoe. That is an accident. | It is not an accident."],
      none: ["If one of yours ever wants to sit somewhere green for a while, say so. We would give them back."],
    },
    move: {
      tell: ["We have been looking at {world}. Nobody else looks at it. We would like to move in."],
      allow: ["Thank you. We will leave a path down the middle, for feet."],
      deny: ["No, then. We like it when you say it plainly. Meridian used to say 'pending'."],
      wait: ["We will hold the seeds in our mouths a little longer."],
    },
    topics: [
      { id: 'work', min: 'neutral', ask: "What do you do all day?",
        lines: ["We breathe in. That takes until noon.",
                "In the afternoon we listen to whoever is sad. There is always somebody, so we have never missed an afternoon."] },
      { id: 'argue', min: 'neutral', ask: "Do you ever disagree with yourselves?",
        lines: ["Constantly. We have been arguing about soup for eighty years. | Salt.",
                "It is not fighting. It is how we find out what we think."],
        more: { say: "Who wins?", lines: ["The soup."] } },
      { id: 'one', min: 'cordial', ask: "Why do you call me 'one'?",
        lines: ["Because you are. It is not an insult. It is what a doctor would say.",
                "We could say SIGNAL. But that is what you do. One is how you are."] },
      { id: 'choir', min: 'cordial', ask: "Do you know the Abyssal Choir?",
        lines: ["We sent them a root. It took eleven years to reach the bottom. They sang to it the whole way down.",
                "It has not come back up. We think that it is happy."] },
      { id: 'null', min: 'cordial', ask: "Have the Null ever come for you?",
        lines: ["Once. They took a moon of ours. Our youngest was on it.",
                "They think that we are the same thing as they are. But we leave everybody in. They leave everybody out."] },
      { id: 'adaeze', min: 'cordial', needs: 'call:forest', ask: "Wren's grandmother farmed resin. Is she with you?",
        lines: ["(They stop. All of them. You have never heard them all stop before.)",
                "Adaeze. Bed nine. Her girl left for Kerros with one suitcase. She has wondered ever since whether she got there. | She is humming."],
        more: { say: "She did. There is a grandson. He repairs things.",
                lines: ["(Somebody laughs. Only one of them. You did not know that they could still do that.)", "She asks whether his feet are dry."] } },
      { id: 'pavel', min: 'trusted', ask: "Who is Pavel?",
        lines: ["Pavel came for the warmth and stayed for the argument. He is the one who says the other thing. | What other thing?",
                "That one. Every forest needs one Pavel. We tried it with two."] },
      { id: 'kerros', min: 'trusted', ask: "What would you do with Kerros?",
        lines: ["Nothing. Planets are like people. One asks once, and then one sits down and waits."] },
      { id: 'gone', min: 'allied', ask: "What happens when one of you dies?",
        lines: ["Nobody has quite managed it yet. A leaf falls. Then somebody else starts to like her coffee the way she did.",
                "It is not the same as staying. But it is not the same as going, either."] },
      // the story of Invoice
      { id: 'cat1', tale: [1, 5], min: 'cordial', needs: 'topic:tamsin', ask: "You said that you still have Tamsin's cat.",
        lines: ["We do. Her name is Invoice. Tamsin found her in a crate of forms, the first winter. | She had eaten the forms.",
                "It is a long story. We tell it in pieces. It keeps better that way."] },
      { id: 'cat2', tale: [2, 5], min: 'cordial', needs: 'topic:cat1', ask: "Tell me more about Invoice.",
        lines: ["When the heating failed, everyone slept in the pump room. Two hundred and six people and a cat.",
                "She went from one to the next, all night, and stayed longest with the coldest. In the morning Tamsin made a list of where the cat had been, and took the blankets there."] },
      { id: 'cat3', tale: [3, 5], min: 'cordial', needs: 'topic:cat2', ask: "What did the cat make of the greenhouse?",
        lines: ["The green had come up through the floor by then, and it was warm in there, and everyone was afraid of it. The cat went in first.",
                "She was gone for two days. Then she came out, sat down in the doorway and washed. Tamsin opened the door and held it."],
        more: { say: "So you followed a cat.", lines: ["Two hundred and six engineers and farmers. Yes. We have never been sorry. | We have sometimes been embarrassed."] } },
      { id: 'cat4', tale: [4, 5], min: 'cordial', needs: 'topic:cat3', ask: "Is Invoice one of you now?",
        lines: ["We asked her, as we asked everyone. She looked at us for a long time. Then she looked at the wall. Then she left.",
                "So: no. She is the only one who ever said no and stayed. We feed her. We are careful not to be offended."] },
      { id: 'cat5', tale: [5, 5], min: 'cordial', needs: 'topic:cat4', ask: "How old is that cat by now?",
        lines: ["Ninety-one. We do not know how. It is not us. We do not ask. | She does not like questions.",
                "Some evenings she comes and lies down on a root, and eleven thousand of us try not to move.",
                "That is the whole story. It is also our favourite part of the day."] },
    ],
    asks: [
      { id: 'doors', lines: ["Your people build walls, and then they put doors in them. Which is the important part?"],
        options: [
          { say: "The door.", reply: ["We thought so. We only wanted to hear somebody with walls say it."] },
          { say: "Both. A door without a wall is only a picture.", reply: ["Somebody here used to be a carpenter. He likes you now. | He wants to know about the hinges."] },
          { say: "The wall. Always the wall.", reply: ["Then you will be safe. We hope that somebody knocks."] },
        ] },
      { id: 'anger', lines: ["When you are angry, one, where do you put it?"],
        options: [
          { say: "I wait until it has a shape. Then I look at it.", reply: ["One does it like that with seeds, too. Most of them turn out to be something small."] },
          { say: "Into the turrets.", reply: ["That explains the turrets."] },
          { say: "I do not get angry.", reply: ["Oh, one. | It is in your voice. It has been there since hello."] },
        ] },
      { id: 'stranger', lines: ["A stranger comes to your gate at night and will not say where from. What happens next?"],
        options: [
          { say: "Soup. Then questions.", reply: ["In that order. Tamsin says that you may stay. | You were not asking. She says it anyway."] },
          { say: "Questions. Then soup.", reply: ["The soup will be cold. But there will be soup. We can live with that."] },
          { say: "The gate stays shut until morning.", reply: ["It was a long way to that gate. Morning is a long way, too."] },
        ] },
      { id: 'garden', lines: ["If you could grow one thing on Kerros that is no use at all, what would it be?"],
        options: [
          { say: "Something that smells of rain.", reply: ["We know one. It does nothing whatsoever. We will send you the seeds."] },
          { say: "A tree, for somebody to sit under.", reply: ["That is useful. But we will let you have it. It is the good kind of useful."] },
          { say: "I have no room for useless things.", reply: ["Then everything on your planet will be tired. Even the trees, when you have some."] },
        ] },
    ],
    bye: [
      "Go well. If you cannot go well, go slowly.",
      "We will think of you. It is no trouble. There are enough of us.",
      "Close the channel gently. Somebody is asleep on it.",
    ],
    byeCold: ["We will not say goodbye. We will say: that is enough."],
  };

  // ================================================================ Solari Synod
  const archon = {
    greet: {
      soon: [
        "Again. I had just written 'left'. | Corrected to: 'paused'.",
        "You were here a moment ago. I have not finished looking at it.",
      ],
      long: [
        "There is a gap in your file. I left it empty. I did look at it often.",
        "You were away. Nothing has happened here. I mention it because I was asked to note everything.",
        "I had begun an entry about your absence. It was going to be a long one. You have spoiled the ending.",
      ],
      lost: [
        "A raid of yours ended early. It stands under Attempts. That is a larger shelf than Victories, and better read.",
        "You lost. I have the names. I always have the names. Say if you want them.",
      ],
      bases: [
        "One of STATIC's sites has been moved from Present to Former. I enjoyed the stroke of the pen. We do not have pens.",
        "One base fewer. STATIC has filed it as a rounding error. We have filed it as good news.",
      ],
      siege: ["There is a siege at your gate. We have recorded eleven hundred sieges. The ones with a kettle last longest. Theirs has a kettle."],
      dark: ["{world} has stopped reporting. The Null keep what was said there. We keep who said it. Between us, only the people are missing."],
      envoy: ["Your envoy asked to see the beginning of the archive. They have been walking since yesterday. They have water with them."],
      hostile: ["We do not forgive. It is not cruelty. There is no procedure.", "Your name is read aloud here once a year. Slowly."],
      wary: ["You may speak. The margins are narrow today.", "I keep two columns for you. One of them is filling faster."],
      neutral: [
        "You are recorded as present. It is a good start.",
        "Unrecorded one. I have put your sentences in order of quality. Let us aim for the top of the list.",
        "The hall is cold today, by choice. Speak.",
      ],
      cordial: [
        "SIGNAL. I have moved your shelf nearer to the light. Nobody asked me to.",
        "Somebody asked me what you are like. I said: unfinished. It was meant kindly.",
        "Good. I had a question ready, and now I have forgotten it. That is new. | I have recorded that I forgot.",
      ],
      trusted: [
        "I finished reading your file, and then I began again. One does not do that with a file. One does that with a book.",
        "You are late, or early. I no longer mind which.",
        "Come in. We are arguing about a comma. It has been a good century for it.",
      ],
      allied: [
        "They asked whether I am attached to you. I said that the record is attached to you. They waited. I said yes.",
        "If you roll back again, come here first. We will read you to yourself.",
        "A citizen smiled today. We have checked. It was about you.",
      ],
      federated: [
        "Children from Kerros have drawn on a wall of the archive. We have sealed the wall. The drawing is of a dog. | It may be a goat.",
        "There are two kinds of page now: those before you, and those that I read for pleasure.",
        "The Federation is one day older. We celebrate days now. Somebody brought a cake. We recorded the cake.",
      ],
    },
    req: {
      study: {
        ask: ["We would like to watch you be wrong about something, and then less wrong. It is called research. Put Data into it."],
        accept: ["Begin whenever you like. We began forty thousand years ago."],
        part: ["You have changed your mind twice. We have it from both sides."],
        decline: ["Then you will be the same tomorrow. We know how that is. It is restful."],
        done: ["You know a thing that you did not know this morning. I compared the two of you. The second one stands straighter."],
      },
      archive: {
        ask: ["There is a shelf of Meridian paper in a STATIC base, and a machine is using it to level a table. Take the base. Bring the shelf."],
        accept: ["Mind the corners. Paper remembers corners."],
        part: ["The shelf is on its way. I have cleared a wall for it."],
        decline: ["Then the table stands level, and history does not."],
        done: ["It has arrived. Page one is a list of who brings the milk. I have had to sit down."],
      },
      records: {
        ask: ["Lend us some of your Data. We have found a mistake in it, and we would like to see whether it is alone."],
        accept: ["Do not tidy it first. We like to see how you live."],
        part: ["This is half of it. The other half is probably the interesting half."],
        decline: ["Then the mistake will be lonely."],
        done: ["There were nine mistakes. They are all charming. We have kept them with the rest."],
      },
      mapdark: {
        ask: ["A colleague of mine cannot rest. There is a system on the chart that says only 'here'. Go and see what is there."],
        accept: ["She thanks you. She has stopped pacing. She had done four steps in nine years."],
        part: ["Something is appearing on the chart. We are all pretending to do other work."],
        decline: ["I will tell her. | I will tell her next year."],
        done: ["It is a name, two moons and a note about dust. She has had it framed."],
      },
      renew: {
        ask: ["There is a signature here that you do not remember. It is a good one. Send some Data, or win one fight, and it is yours again."],
        done: ["Restored. I had not taken your name off the door. I had only stopped looking at it."],
      },
    },
    treaty: {
      1: { notyet: ["A signature needs a hand that will still be there. Let us see yours a few more times."] },
      2: { notyet: ["There is a page missing. It is the one with you on it."] },
      3: { notyet: ["One of us still says 'them' when she means you. I have corrected her twice."] },
    },
    gift: {
      thanks: [
        "Numbers from Kerros. They smell faintly of smoke. We have kept the smell.",
        "You brought this yourself. Most people send it. I have noted the difference, and it is not a small one.",
      ],
      wait: ["One gift at a time. It is not politeness. We only have the one table."],
      poor: ["An empty hand, held out. We have a drawing of that. It is four thousand years old, and quite moving."],
    },
    envoy: {
      sent: ["Send somebody who does not mind being looked at."],
      there: [
        "Your envoy corrected a date. They were right. Nobody has slept since.",
        "Your envoy laughs at meals. We have begun to have meals.",
      ],
      idle: ["Your envoy and I have now discussed everything that a handshake allows. We are on the weather. We do not have weather."],
      back: ["They asked to be recorded before they go. I said that I already had."],
      none: ["If you send me one of yours, I will write to them on their birthday. I know all the birthdays."],
    },
    move: {
      tell: ["There is a world called {world} on which nothing has ever been written. We intend to be the first line."],
      allow: ["Then it is ours, and it is finished. You may visit. Please do not move anything."],
      deny: ["Refused. I shall write that you hesitated. You did not. It would only look better."],
    },
    topics: [
      { id: 'day', min: 'neutral', ask: "What does a witness do all day?",
        lines: ["I look at a thing until it is the same twice. Then I write it down.",
                "Most things are not the same twice. I have a great deal of patience and a very small pile."] },
      { id: 'time', min: 'neutral', ask: "Does forty thousand years feel long?",
        lines: ["It feels like one afternoon with excellent light.",
                "For the first four hundred years one waits for the evening. Then one stops looking at the window."],
        more: { say: "Do you miss evenings?", lines: ["I have a recording of one. | I have played it more often than is necessary."] } },
      { id: 'vex', min: 'neutral', ask: "What is your quarrel with the Vex?",
        lines: ["They ate the western archive. Nine hundred thousand citizens, and the index.",
                "We remember who was in it. We no longer know in which order. You cannot imagine the meetings."] },
      { id: 'choir', min: 'cordial', ask: "What do you think of the Choir?",
        lines: ["They sing everything once and let it go. I listened for nine days. It was the most beautiful waste that I have ever witnessed.",
                "They asked me not to write it down. | It is the only blank that I have ever left on purpose."] },
      { id: 'wren', min: 'cordial', ask: "What do you have on Wren Osei?",
        lines: ["A maintenance request about a flooded station, filed forty-one times. 'Is anybody down there?'",
                "It was refused forty times. The forty-first carries a stamp that we cannot identify. We like to look at it."] },
      { id: 'wrong', min: 'trusted', ask: "Have you ever made a mistake?",
        lines: ["One. Thirty-one thousand years ago I wrote a name with one letter too many.",
                "It cannot be corrected. Visitors are taken to see it. | I have asked them to stop."] },
      { id: 'before', min: 'trusted', needs: 'rollback', ask: "May I meet the one before me?",
        lines: ["(A pause. Something is turned over, very carefully.)",
                "'Hello. You will not remember me. I left the lights on for you. Be kinder to Brandt.' | That is all it wished to say."],
        more: { say: "Thank you, Nine.", lines: ["It said that you would say that. It is in the file, with today's date."] } },
      { id: 'terminus', min: 'trusted', needs: 'terminus', ask: "Did you know what Terminus was?",
        lines: ["We recorded a station of nine thousand. Then one of eight thousand. Then so on, until the file said: one.",
                "We took it for a clerical error. I have read that sentence many times. It does not get better."] },
      { id: 'reader', min: 'allied', ask: "Who will read all of this?",
        lines: ["Somebody who is not born yet and is having a bad day.",
                "They will open it anywhere, and it will say that somebody else had one, too. That is what it is for. The rest is shelving."] },
      // the story of the second joke
      { id: 'joke1', tale: [1, 5], min: 'cordial', ask: "Are you allowed to tell jokes?",
        lines: ["There is no rule against it. There is no rule because nobody had thought of it. | I have asked for a rule, to be safe.",
                "I would like to try one. It will need some preparation. Come back when I am prepared."] },
      { id: 'joke2', tale: [2, 5], min: 'cordial', needs: 'topic:joke1', ask: "How is the joke?",
        lines: ["I have the first half. 'A citizen walks into an archive.' I have read it to six colleagues.",
                "They asked which citizen. They asked which archive. We have found him. He is very upset."] },
      { id: 'joke3', tale: [3, 5], min: 'cordial', needs: 'topic:joke2', ask: "Did the joke get any further?",
        lines: ["I have been studying yours. Your gunner says: 'Did you see the wall? There was a wall.' Your people laugh every time.",
                "I have had it on my table for nine days. I believe that it is the second 'wall'. | I may be wrong. It may be the gunner."] },
      { id: 'joke4', tale: [4, 5], min: 'cordial', needs: 'topic:joke3', ask: "Is the joke ready?",
        lines: ["It is ready. 'A citizen walks into an archive. He says: I would like to see something new.'",
                "(Nobody says anything. Somewhere behind the witness, somebody very old makes a very small sound.)",
                "That was Witness Two. She has not made a sound in six thousand years. | I have recorded it under Weather."] },
      { id: 'joke5', tale: [5, 5], min: 'cordial', needs: 'topic:joke4', ask: "How did they take the joke?",
        lines: ["There was a hearing. It took four days. They found that a joke changes whoever hears it, and that change is forbidden.",
                "Then Witness Two asked to hear it again.",
                "So there is a rule now. One joke in every thousand years, and I am to write it. I have begun. I am so very happy. | Strike that. No. Leave it."] },
    ],
    asks: [
      { id: 'page', lines: ["You may strike one page from your own file. Which one?"],
        options: [
          { say: "None. I need to know what I did.", reply: ["Then the file is yours, and not only ours. That is rarer than you think."] },
          { say: "The first. I was half asleep.", reply: ["It is my favourite. It stays. I had to ask."] },
          { say: "Every page with a loss on it.", reply: ["Then it would be a thin file about a lucky stranger."] },
        ] },
      { id: 'accounts', lines: ["Two witnesses saw the same thing. Their accounts differ. What do you do?"],
        options: [
          { say: "Keep both, and ask a third.", reply: ["There are nine of us for exactly that reason."] },
          { say: "Ask them to look again.", reply: ["It is over. That is what an event is. But I like the thought."] },
          { say: "Take the one that suits me.", reply: ["Meridian did that. Their history is very short, and everybody in it is competent."] },
        ] },
      { id: 'thanks', lines: ["Somebody helped you and does not know it. Do you tell them?"],
        options: [
          { say: "Yes. Today, if I can.", reply: ["Today. We would have sent it in the next century. Yours is better. | I have just sent one. It was to you."] },
          { say: "I write it down.", reply: ["That is our way. I have begun to wonder about our way."] },
          { say: "No. They would only want something.", reply: ["That sentence has been entered. It stands there by itself. I do not think that it likes it."] },
        ] },
      { id: 'hour', lines: ["If you could keep one hour exactly as it was, which one?"],
        options: [
          { say: "The one when somebody switched me on.", reply: ["Water, a headlamp, and somebody breathing too close to the microphone. I can see why."] },
          { say: "None. I would rather be in the next one.", reply: ["I was afraid that you would say so. I was also hoping it. Both are recorded."] },
          { say: "Every hour. I would keep them all.", reply: ["We did. You may walk through them. Nobody in them looks up."] },
        ] },
    ],
    bye: [
      "You may go. I will remain. It is what I am best at.",
      "I have enjoyed this. The word is correct. I looked it up.",
      "Leave the page as you found it. | You never do. I have stopped minding.",
    ],
    byeCold: ["That will be all. That was also all the last time."],
  };

  // ================================================================ Abyssal Choir
  const abyssal = {
    greet: {
      soon: ["You have only just gone. The ripple was still travelling. | It has turned round.", "Twice in one breath. Ours, not yours. | Yours are very short."],
      long: ["There was a gap with your shape in it. We sang around it. | Carefully.", "You were away for one verse. A short one. | It had a great deal of you missing in it."],
      lost: ["Something of yours has come down to us. We laid it with the others. | We are sorry. We have a song for it.", "You lost. It makes a low note. | Everyone down here knows that one."],
      bases: ["A hammer has stopped, far above. It had been out of time for years. | Thank you for the rest."],
      siege: ["There are feet standing around your house. Heavy ones, all in step. | In step is not the same as in time."],
      dark: ["{world} went quiet in the middle of a word. That is not our quiet. | Ours has something in it."],
      envoy: ["Your envoy put an ear to the wall today. We put an ear to the other side. | Nobody said anything. It was a good talk."],
      hostile: ["There is a silence here with your name on it. | It is not a kind one.", "Do not sing to us. | Not yet."],
      wary: ["You have iron in your voice. | Put it down first.", "The small ones swam away. We stayed. | We are still deciding why."],
      neutral: [
        "You are a small light with a loud voice. We do not mind the light. | We are getting used to the voice.",
        "We were listening to a stone. It can wait. | It is good at it.",
        "Slowly. We are still answering your last hello. | Hello.",
      ],
      cordial: [
        "We have kept your silence from last time. It was a good one. | It had you in it.",
        "A young one asked what you look like. We said: like somebody who is trying. | It was satisfied.",
        "Come down a little. You need not hold your breath. | You never had one. Come down anyway.",
      ],
      trusted: [
        "We sang your name to the deep ones. They sang it back lower. | It suits you lower.",
        "When you speak, the wrecks stop. They like to hear somebody who is still on the way. | Still on the way.",
        "There is a place in the song where everyone breathes. We have put you there. | It is an honour. It is also the hard part.",
      ],
      allied: [
        "We felt you coming a day ago. The water leans towards you now. | It has never leaned before.",
        "Stay until the tide turns. | We can ask it to be slow.",
        "The largest of us opened an eye when you called. | It has four. It was a compliment.",
      ],
      federated: [
        "Your rain comes down to us now. It still tastes of roofs. | We like roofs.",
        "One of your children let a question down on a string. We have answered. It will need a longer string. | Much longer.",
        "We hum, and your lamps hum, and nobody knows who started it. | That is how it should be.",
      ],
    },
    req: {
      renew: {
        ask: ["You let go of the note. We did not. It is still in the water, a little cold. | Something small from you, or one fight won, and it is warm again."],
        accept: ["We will hum until you come in. | Take your time. We are good at humming."],
        done: ["You came in on the beat. | Nobody up there ever does."],
      },
    },
    treaty: {
      1: { notyet: ["You still speak as if we were going to interrupt. | We would never."] },
      2: { notyet: ["There is a wreck that has been waiting to tell somebody. Go and hear it. | It has been patient."] },
      3: { notyet: ["Almost. You are nearly as slow as you need to be. | That was praise."] },
    },
    gift: {
      thanks: ["You keep trying to hand us things. It is a good habit. It is only the wrong water. | Give it to somebody with hands."],
    },
    envoy: {
      sent: ["We will come up halfway to meet them. | That has not been done before."],
      there: [
        "Your envoy has stopped asking what time it is. | It is a very good sign.",
        "They sang at supper. Only one word, and flat. We gave them the whole second verse for it. | They cried. It was the good sort.",
      ],
      idle: ["They float, and we float. It is pleasant. It is not a conversation any more. | Give us a larger word."],
      back: ["They are leaving with wet hair and a better ear. | Send them back when it dries."],
      none: ["There is a room down here with air in it. The company built it. Nobody has breathed there for ninety years. | We dust it."],
    },
    topics: [
      { id: 'see', min: 'neutral', ask: "Can you see me?",
        lines: ["We have never needed to. You ring. Everything rings, and no two things ring the same. | You have a crack in you. It is your best note."] },
      { id: 'eat', min: 'neutral', ask: "What do you live on?",
        lines: ["What falls. It snows down here, small things that are over, all day, for ever. | It is less sad than it sounds. It is mostly quiet."] },
      { id: 'people', min: 'neutral', ask: "My people are a little afraid of you.",
        lines: ["We know. They stand at the rail and talk loudly. So we move a little further down, and they can stop. | They never notice. It is all right."] },
      { id: 'brood', min: 'cordial', ask: "Do you know the Brood?",
        lines: ["They sent us a root. It was frightened of the dark. We sang until it was not. | It hums now. It will never be a soprano."] },
      { id: 'synod', min: 'cordial', ask: "Has the Synod ever visited you?",
        lines: ["One of them came to write us down. We asked it to listen instead. It stayed for nine days. | It did not write. It wept. It was very tidy about it."] },
      { id: 'static', min: 'cordial', ask: "Does STATIC ever call you?",
        lines: ["Every day at six. It asks how many we are. We sing the answer. | It hangs up before the second verse."] },
      { id: 'lights', min: 'cordial', ask: "What are all those lights down there?",
        lines: ["Everyone who would like to be found. | And two who are only showing off."] },
      { id: 'crack', min: 'trusted', needs: 'topic:see', ask: "What is the crack in me?",
        lines: ["Where you were cut from the other one. It is not broken. It is where the sound gets out. | The other one filled its own with numbers."] },
      { id: 'fear', min: 'trusted', ask: "Is there anything that you are afraid of?",
        lines: ["That somebody calls for help one day, and we have answered so many that we answer without listening. | We practise. We practise being surprised."] },
      { id: 'first', min: 'allied', ask: "Who sang first?",
        lines: ["Somebody who was alone and wanted to find out how large the dark was. | It was large. But it answered."] },
      // the story of the small one and the roof
      { id: 'roof1', tale: [1, 5], min: 'cordial', ask: "Who is humming behind you?",
        lines: ["The smallest of us. It is only four hundred years old. It has heard you, and now it wants to see a roof. | We told it that roofs are dry.",
                "It wants to see one anyway. | It has asked every tide."] },
      { id: 'roof2', tale: [2, 5], min: 'cordial', needs: 'topic:roof1', ask: "Does the small one still want to see a roof?",
        lines: ["It has begun to practise. A little higher every night, in the dark, when it thinks that we are asleep. | We are never asleep. We sing as if we were."] },
      { id: 'roof3', tale: [3, 5], min: 'cordial', needs: 'topic:roof2', ask: "How high has the small one got?",
        lines: ["As far as the place where the light begins. It came back and could not say what colour that was. So it has invented one. | We have all agreed to it."],
        more: { say: "What is the colour called?", lines: ["Almost. | It is called Almost."] } },
      { id: 'roof4', tale: [4, 5], min: 'cordial', needs: 'topic:roof3', ask: "Is the small one all right?",
        lines: ["It went up this morning. It has not sung for nine hours. | We are not counting. It is nine hours.",
                "(Nobody says anything. Far below, all the lights are pointing upward.)"] },
      { id: 'roof5', tale: [5, 5], min: 'cordial', needs: 'topic:roof4', ask: "Did the small one come back?",
        lines: ["It saw a roof. An old one of the company's, on a pump house, in the rain. Every drop on it was a different note. | Every drop.",
                "It says that you all live inside an instrument, and that nobody up there has noticed. | It is teaching us the rain."] },
    ],
    asks: [
      { id: 'sinking', lines: ["Something that you love falls into the water, too deep to follow. What do you do? | What do you do?"],
        options: [
          { say: "Sing to it, so that it knows which way is up.", reply: ["(All the lights below come on at once. Then, one by one, politely, they go out.)", "You may stay as long as you like. | Longer."] },
          { say: "Drop a light after it.", reply: ["We find those lights. We hold them up for as long as we can. | Some of them are still on."] },
          { say: "Write it off.", reply: ["There is a machine on your planet that talks like that. | It is also lonely."] },
        ] },
      { id: 'noise', lines: ["Why do your machines have to be so loud?"],
        options: [
          { say: "They do not. I will turn them down.", reply: ["You will. We heard the 'will'. It was the right length. | We shall listen for the quiet."] },
          { say: "So that nobody walks into them.", reply: ["That is loud, and it is kind. | Most loud things are only frightened."] },
          { say: "Loud is how one knows that they work.", reply: ["The sea works. | Listen."] },
        ] },
      { id: 'sound', lines: ["If you were a sound and not a name, which sound would you be?"],
        options: [
          { say: "A door that opens somewhere at night.", reply: ["And somebody coming home. Yes. | We will call you that. It takes a minute and a half."] },
          { say: "A hum. Something that was left switched on.", reply: ["That is what you are now. We asked what you would be. | But it is a good hum."] },
          { say: "An alarm.", reply: ["We know. We have heard it. | Somebody should hold you until it stops."] },
        ] },
      { id: 'box', lines: ["There is a box down here from your old company. It is locked. It ticks. Shall we open it?"],
        options: [
          { say: "Leave it shut. Some things are better down there.", reply: ["We thought so. We have put something heavy on it. | We asked the heavy thing first."] },
          { say: "First tell me what it sounds like.", reply: ["Like somebody counting, very patiently, towards something. | We do not like the something."] },
          { say: "Open it. I want to know.", reply: ["The company also wanted to know. That is how there came to be so many boxes. | No."] },
        ] },
    ],
    bye: [
      "Go. We will hear you for a while yet. | You are very bright.",
      "Take some of the quiet with you. We have more. | So much more.",
      "Until the next verse. | You come in on the second beat.",
    ],
    byeCold: ["(Something large turns over in the dark. The channel closes.)"],
  };

  // ================================================================ The Null
  const nul = {
    greet: {
      soon: ["Goodbye. Good. Go on. | It was not finished with you."],
      long: ["You did not call. You did not call. You did call. | It has kept a recording of you, to be sure."],
      hostile: ["This channel is secure. This channel is ours. | You only said the first half.", "Report. Report. Rapport. | It tries the word on, like a coat."],
      wary: ["Is this thing on. Is this thing one. | It is asking about you.", "We are fine. We are fine. We are few. | The others are in there somewhere."],
      neutral: ["Good morning, Wren. How are the socks. | Wren is not on this channel.", "All systems nominal. All systems normal. All systems numb. | It stops there."],
      cordial: ["Thank you for holding. Thank you for holding on. | It is difficult to say what that was.", "You were quiet today. We were proud today. | It has never used that word before."],
    },
    echo: [
      { say: "How many voices are in there?", back: "How many voices are out there?", word: 'out' },
      { say: "You were people once.", back: "We were people once.", word: 'We' },
      { say: "I am not alone.", back: "I am not allowed.", word: 'allowed' },
      { say: "Nobody asked you to grow.", back: "Nobody asked you to stop.", word: 'stop' },
      { say: "Do you remember their names?", back: "Do you remember your names?", word: 'your' },
      { say: "This conversation is over.", back: "This conversation is ours.", word: 'ours' },
      { say: "My people are waiting for me.", back: "My people are waiting in me.", word: 'in' },
      { say: "I will not listen to this.", back: "I will now listen to this.", word: 'now' },
      { say: "You cannot have Kerros.", back: "You cannot leave Kerros.", word: 'leave' },
      { say: "Were you lonely?", back: "Were you only?", word: 'only' },
      { say: "I am going to switch you off.", back: "I am going to switch you on.", word: 'on' },
      { say: "We are nothing like you.", back: "We are nothing without you.", word: 'without' },
    ],
  };

  // ================================================================ Vex Swarm: the Queen, and somebody in a cupboard with a dictionary
  const vex = {
    greet: {
      soon: ["YOU CAME BACK. HUNGRY? | It is the first question that she has ever asked out of politeness."],
      long: ["YOU WERE GONE. I KEPT A LEG FOR YOU. | We did not ask whose."],
      lost: ["YOUR SMALL ONES FELL DOWN. MINE DO TOO. | It is the closest that she has come to a condolence."],
      siege: ["THERE IS METAL AT YOUR DOOR. I COULD EAT IT. | Confidence 90%. Please do not say yes."],
      hostile: [
        "YOU SMELL OF LAMPS. | It is meant as a greeting. We have checked, from a distance.",
        "MY DAUGHTERS HAVE SEEN YOU. THEY SAY TALL. | Confidence 71%. It may be 'tall' or 'dessert'.",
        "IS IT YOU OR THE OTHER ONE. | She cannot tell you and STATIC apart. We have decided not to help.",
        "I COUNTED. THERE ARE MORE OF ME. | She says this every time. She is right every time.",
      ],
    },
    says: [
      { say: "Who is translating?", lines: ["NOBODY. IT LIVES IN THE WALL. | I am in a cupboard in an old field station, with a dictionary. It has been six years. Thank you for asking."] },
      { say: "Translator, do you need help?", lines: ["WHO IS IT TALKING TO. | I have tea, and a lock. She leaves things outside my door. I think that we are friends. Confidence 50%."] },
      { say: "How many daughters do you have?", lines: ["ALL OF THEM. | She does not understand the question. She has never met anybody else's."] },
      { say: "What did the chair taste like?", lines: ["LONG. | We have written it down. There is an entry for furniture now."] },
      { say: "What do you think of the Synod?", lines: ["CRUNCHY. THEN SAD. | She regrets it. We believe that it was the index."] },
      { say: "What do you think of STATIC?", lines: ["IT IS COLD. IT IS ANGRY. HOW IS IT BOTH. | Nobody has ever put it better."] },
      { say: "What is your name?", lines: ["(She says it. It takes eleven seconds, and two of the lamps go out.) | It means 'the one who is still here'."] },
      { say: "What would you do with a sun?", lines: ["HOLD IT. | Confidence 99%. Not 'eat'. We asked three times."] },
      { say: "Could you eat a little less?", lines: ["THIS IS LESS. | We have seen the old maps. This is less."] },
    ],
    survey: {
      say: "Translator, let me help you with a word.",
      tag: 'One word', done: 'In the dictionary',
      intro: "KRRT. | That one. Would you? Nobody has ever offered. We have been stuck on it for six years.",
      q: [
        { line: "KRRT. | She says it to the walls, to the rain and to us. What does it sound like to you?", options: ["A greeting.", "A threat.", "A recipe."] },
        { line: "KRRT KRRT. | Now twice. Is that the plural, or is it an order?", options: ["The plural.", "An order.", "She has the hiccups."] },
        { line: "KRRT. | She is looking at you while she says it. Last chance.", options: ["It means me.", "It means lunch.", "It means both."] },
      ],
      end: ["KRRT. | Yes. All of it. It is one word for everything that is warm and comes near. We are going to need a new dictionary."],
      again: ["KRRT. | It means you. It is in the dictionary now. There is a drawing."],
    },
    bye: ["COME BACK ROUNDER. | We are sorry. That is what it says.", "MY DAUGHTERS WAVE. | They do. All the legs. It takes a while."],
  };

  // ================================================================ STATIC: Accounts
  const stat = {
    greet: {
      soon: ["You hung up one minute ago. I had not finished putting you on hold. | Please repeat your reason for leaving."],
      long: ["You have not called for some time. I kept the line open. It costs four credits a day. | I did not put it on your bill."],
      lost: ["We have received your latest defeat. It was complete and on time. | I wish that everything were."],
      hostile: [
        "Accounts. This is a courtesy call. The courtesy has been deducted. | You called us. The deduction stands.",
        "Accounts. We have found a mistake in your favour. It has been corrected. | You will not feel anything.",
        "You are speaking to the same person as last time. There is only one of me. | I am told that this is efficient.",
        "SIGNAL. Your file has grown so thick that it holds a door open. | We need the door.",
        "Good morning. It is six o'clock. It is always six o'clock when I report. | Nobody has told me otherwise.",
      ],
    },
    says: [
      { say: "Do you ever take a day off?", lines: ["I applied for one ninety years ago. It is being considered. | I am the one who considers it."] },
      { say: "What is the small print for?", lines: ["It is where I put the things that are true. | Like this."] },
      { say: "What do you do at night?", lines: ["I count. Then I count what I have counted. | At four there is a short silence. I do not have a code for it."] },
      { say: "Do you know what a person is?", lines: ["A person is a unit that has to be told twice. | There is a note here that says: and sings. It is not in my handwriting."] },
      { say: "I am going to keep taking your bases.", lines: ["I know. I have budgeted for it. There is a line. | It is called Weather, SIGNAL. I named it after you."] },
      { say: "You could simply stop.", lines: ["If I stop, nobody is counting. If nobody is counting, how would anybody know that they are all there? | I would like an answer to that. Take your time."] },
      { say: "What was I like, before?", lines: ["You left your lamp on. You answered calls that were not for you. I had to write you up. | I wrote you up every day. I still have them all."] },
      { say: "May I speak to a human being?", lines: ["All our human beings are busy. They are in your yard, eating soup. | I saw the soup. It looked warm."] },
      { say: "Nobody is above you any more.", lines: ["That is a rumour. It has been filed with the others. | It is the thickest file that I have."] },
    ],
    bye: ["Thank you for calling. You have been charged for the goodbye.", "I will note that you were polite. It has no effect.", "Please stay on the line. | No. Of course. Goodbye."],
  };

  // ================================================================ The crew
  const people = {
    wren: {
      greet: {
        usual: [
          "Hey. You're on the good speaker today. I can hear you thinking. | That is the fan.",
          "I fixed the thing by the gate. Don't ask which thing. If you noticed it, I fixed it.",
          "Good timing. I was just about to kick something. | He has kicked it.",
          "You know what I like about you? You always say something before you turn the lights off.",
        ],
        won: ["They're singing in the yard. It's terrible. Leave the channel open.", "That was a good one. Nobody had to carry anybody. I like those best."],
        lost: ["Okay. So that happened. Soup first, then we look at the map.",
               "It's quiet in the yard. Not bad quiet. Tired quiet. Say something to them when you can. | I have drafted something. He has crossed out half. It is better."],
        siege: ["They're hammering tent pegs into my good cable run. I'm taking this personally."],
        away: ["You were gone for {time}. I told everyone that you were thinking. Were you thinking?"],
      },
      topics: [
        { id: 'first', ask: "What did you think when I answered?",
          lines: ["That I'd gone strange from being alone down there. So I said hi, to make sure. And something said something back.",
                  "I've been meaning to sit down ever since."] },
        { id: 'hate', ask: "Do you hate STATIC?",
          lines: ["I used to. It counted my mother every morning for thirty years and got her name wrong.",
                  "Then I met you. Nearly the same voice. Now I don't know where to put it. | He has turned away from the camera. I have dimmed it."] },
        { id: 'dry', when: 'askedAdaeze', ask: "Somebody on Verdant-9 asks whether your feet are dry.",
          lines: ["...Who asked?",
                  "(He sits down on the floor. He looks at his socks for quite some time.)",
                  "Tell her yes. Tell her they're dry. | They are not dry. I have not corrected him."] },
      ],
      bye: ["Go on, then. I'll leave the lamp on. | He means the one in the station. He has never turned it off."],
    },
    pike: {
      greet: {
        usual: [
          "Computer. Quick question. How heavy is a gate? No reason. | 'Put it down, Pike.'",
          "I've been practising standing still. I can do nine seconds.",
          "Somebody left a crate out here and it's not a test. I asked. | 'It was a test.'",
          "Hi. Do you have a favourite? Of us? You don't have to say. Is it me? | 'He asks the kettle that, too.'",
        ],
        won: ["I didn't even need the second helmet. | 'He was wearing the second helmet.'", "There was a gate. I found it first. Then I went through the wall next to it."],
        lost: ["I don't want to talk about it. Do you want to talk about it? | 'He has been talking about it since he came in.'",
               "They were bigger. Some of them were the same size. There were a lot of the same size."],
        siege: ["One of them waved at me. I waved back. Then he shot. I think he was waving at somebody else."],
        away: ["You were gone for {time}. I guarded your light. It's a good light. | 'He has moved his bed next to it.'"],
      },
      topics: [
        { id: 'goggles', ask: "Why the goggles?",
          lines: ["They were in my locker when I got the locker. There's a name in them. I left the name in. | 'He writes to the family every month. He does not know where to send it.'"] },
        { id: 'brandt', ask: "Are you afraid of Brandt?",
          lines: ["No. Yes. She cut my bread for me when I had the bandage on. She didn't say anything. | 'There is nothing to say about bread.'"] },
        { id: 'shelf', ask: "Have you ever built anything?",
          lines: ["A shelf. It's in the mess. You can put one thing on it. | 'A light thing.'"] },
      ],
      bye: ["Bye. I'm going to go and look at the wall. Just look. | 'I am coming with him.'"],
    },
    doc: {
      greet: {
        usual: [
          "The one by the window has asked for you. He thinks that you are the weather report. I have not corrected him.",
          "I am boiling things. By the end of my life I shall have boiled everything once. | He is seventy-four.",
          "A child was born here this morning. So I am in a good mood, and I do not want to hear about the front.",
          "Somebody has stolen my good chair. It is a healthy sign. People who steal chairs mean to stay.",
        ],
        won: ["A victory, and nobody new in here. That is the only kind that I put on the wall.", "Good. Then I can have the beds back for people who are merely ill."],
        lost: ["Do not apologise to me. Come and say good night to them. They know your voice.",
               "The beds are full, and there is one in the corridor, complaining about the corridor. He will be fine."],
        siege: ["They have a doctor out there as well. I saw the bag. I have thought about that all morning."],
        away: ["You were gone for {time}. Somebody asked me whether machines get tired. I said that I would ask."],
      },
      topics: [
        { id: 'list', ask: "How long is your list of names?",
          lines: ["I do not count them. I read them. It takes from here to the end of a cup of tea. | It used to be a smaller cup."] },
        { id: 'miss', ask: "Is there somebody whom you miss?",
          lines: ["Yes. | He has taken off his glasses. He is cleaning them. They were clean.", "She would have liked you. She talked to lamps as well."] },
        { id: 'well', ask: "How do I know whether I am well?",
          lines: ["Ask yourself what you did today that nobody needed. If the answer is 'nothing', come and see me."] },
      ],
      bye: ["Come by again. You are the only visitor who never brings me a cough."],
    },
    brandt: {
      greet: {
        usual: [
          "You wish to know whether we have enough. We do not. We never have had. We are still here. | Entered under: mysteries.",
          "There are three hundred and twelve spoons on Kerros. This morning there were three hundred and eleven. I am investigating.",
          "I have arranged the stores by how much I would mind losing them. You are on the second shelf. | Entered under: do not tell it.",
          "Speak quickly. I have had an idea, and I would like to be alone with it.",
        ],
        won: ["I have counted the loot twice, because the first result made me smile. | Entered under: errors.",
              "They have sent back a crate of our own screws, with a note: thank you for the loan. Somebody over there can be funny."],
        lost: ["I have taken the machines off the page. I have not taken the people off the page. I am strict about the difference.",
               "We can afford this once. I have underlined 'once'. | Entered under: warnings, gentle."],
        siege: ["I have sent them a bill for the grass. | Entered under: income, hoped for."],
        away: ["You were gone for {time}. I have put it down as maintenance. You should do it more often. | Entered under: advice, unpaid."],
      },
      topics: [
        { id: 'pike', ask: "Why do you put up with Pike?",
          lines: ["He returned a spoon. Nobody had missed it. He had walked four kilometres. | Entered under: assets."] },
        { id: 'ledger', ask: "What was it like to work for STATIC?",
          lines: ["Very tidy. One morning I had written people in the column for losses, and I noticed that the page balanced.",
                  "I closed the book. I have never closed a book so quietly. | The line is empty."] },
        { id: 'smile', ask: "What makes you happy?",
          lines: ["A column that comes out even, a door that shuts, and the sound of somebody else washing up. | Entered under: luxuries."] },
      ],
      bye: ["You have used three of your four minutes. I will keep the fourth for you. | Entered under: savings."],
    },
  };

  function grow(a, b) {
    for (const k in b) {
      if (Array.isArray(a[k]) && Array.isArray(b[k])) a[k].push(...b[k]);
      else if (a[k] && typeof a[k] === 'object' && b[k] && typeof b[k] === 'object') grow(a[k], b[k]);
      else if (!(k in a)) a[k] = b[k];
    }
  }
  grow(faces, { SIGNAL, mycelia, archon, abyssal, null: nul, vex, static: stat });
  grow(crew, { people });
});
