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
    request:     ["I have not forgotten what you asked.", "Tell me again about that thing you need."],
    treatyReady: ["Shall we make it official?"],
    treatyNot:   ["What are we still missing?"],
    move:        ["Let us talk about {world}."],
    question:    ["You had a question, and I am listening."],
    talk:        ["There is something I would like to know.", "Let me ask you about something else."],
    gifts:       ["I have brought something."],
    giftBiomass: ["Biomass, picked this morning.", "More green, for you."],
    giftData:    ["Some Data, with sources.", "Data, sorted this time."],
    envoySend:   ["Somebody here has volunteered to live with you."],
    envoyAsk:    ["Is my envoy behaving?"],
    envoyBack:   ["I would like my envoy back, please."],
    accept:      ["I will see to it.", "Yes, give me a little time."],
    give:        ["As promised."],
    givePart:    ["It is not all of it, but it is a start."],
    decline:     ["I cannot spare it.", "Ask me another time."],
    think:       ["I need to look at my stores first."],
    sign:        ["Give me the pen."],
    notSign:     ["Let me read it once more."],
    allow:       ["Take it and look after it."],
    deny:        ["{world} is not free."],
    wait:        ["Not today, later."],
    undecided:   ["Give me a while to think about it."],
    back:        ["On another subject."],
    bye:         ["I will call again.", "Somebody is knocking, I think it is Pike.", "Thank you for your time."],
  };

  // ================================================================ Mycelia Brood
  const mycelia = {
    greet: {
      soon: [
        "You were just here. Did you forget something, or get kept?",
        "Twice before the kettle boiled. | Everyone knows, we told them.",
      ],
      long: [
        "It has been a while, one, and we grew. You will have to look higher.",
        "There is moss on this channel now. We left it, it likes it.",
        "It was a long quiet. We had time to think about you twice.",
      ],
      lost: [
        ["You lost one, sit a moment.", "What falls in a forest is never wasted."],
        ["We felt some of yours stop.", "We are sorry, in all the voices we have."],
      ],
      bases: [
        ["One fence fewer on your planet.", "We felt the ground breathe out."],
        "The red machine counts, and is short. Was that you?^ It was you.",
      ],
      siege: [["Iron stands in your yard, not growing.", "Need somewhere warm for the small ones?"]],
      dark: ["{world} has stopped humming. We know that quiet, nobody rests in it."],
      envoy: ["Your envoy has planted beans. We may have helped. | We helped."],
      hostile: ["You brought the smoke in this channel.", "Say it from there, come no closer."],
      wary: [
        "We know your voice. We have not decided to know it well.",
        "Speak, we have a hand on the door. | Several hands.",
      ],
      neutral: [
        ["You came back, some of us bet on that.", "Others bet against: we paid ourselves."],
        ["We are having soup, as we always are.", "It is less strange than it sounds. | It is a little strange."],
        "Is it dusty where you are? You sound dusty.",
      ],
      cordial: [
        "We were about to think of you. You have saved us the trouble.",
        ["We grew you a chair.", "Then one asked what you would sit with.", "It is still a nice chair."],
        ["One dreamed of your Dome, so all did.", "You should water the left side."],
      ],
      trusted: [
        "We no longer call you 'the machine'. There was no vote. There never is.",
        ["One, good: we have a question on rain.", "We want to ask someone not us."],
        "You may be quiet here, if you like. We are good at quiet company.",
      ],
      allied: [
        ["The oldest root asked after you.", "It asked after nobody since the ice."],
        "Our young heard of Kerros and want Pike. | We said no, they asked again.",
        ["If you tire of being one, we are here.", "If you never do, we are still here."],
      ],
      federated: [
        ["We rained on a world of yours today.", "A child stood in it and did not go in."],
        "Nobody knows who said 'we' first. We think that it was you.",
        "Good morning, one, all of ours is awake. All of yours is having breakfast.",
      ],
    },
    req: {
      feed: {
        ask: ["The roots found something new to try. They want Biomass: yours is like rain. | Ours tastes of us."],
        accept: ["We knew that you would. We did not say so. We hummed it."],
        part: ["That went down quickly. Now there is a polite silence. It means: more."],
        decline: ["Then we will lean on each other. We are good at leaning."],
        done: ["Fed, and you should see the west side. It is a colour we have no word for."],
      },
      green: {
        ask: ["Your star chart made one of us cry. Would you put a little air on a rock?"],
        accept: ["Start anywhere. Bad soil just needs talk."],
        part: ["There is a smell there now. The first one it has ever had. Keep going."],
        decline: ["We will look at the other sky a while."],
        done: ["It rained there. Once, for four minutes. We all held our breath. | All of it."],
      },
      tend: {
        ask: ["Would you cut the beds in your Dome? They say it is getting loud in there."],
        accept: ["Cut above the second leaf. The second leaf knows why."],
        part: ["We can feel it from here. It is like having your hair cut."],
        decline: ["They will grow into the lamps, then. They always wanted to see them."],
        done: ["All cut, and already plotting again. Good: so one knows that they are well."],
      },
      rust: {
        ask: [["A red light stares into our valley.", "The young cannot sleep.", "Put out two of its houses."]],
        accept: ["Thanks, bring nothing back from there. We know that smell."],
        part: ["One of the lights has gone out. Somebody small has fallen asleep."],
        decline: ["We will grow something tall before it. It takes forty years, we have them."],
        done: ["The valley is properly dark, with frogs."],
      },
      renew: {
        ask: [["You forgot, and the promise slept too.", "A gift or a won fight will wake it. | We have been saying your half for you."]],
        done: ["It opened its eyes and asked for you. We said: resting."],
      },
    },
    treaty: {
      1: { notyet: ["What do your hands do, unasked? We do not know yet."] },
      2: { notyet: ["Not yet: a hedge takes over a week."] },
      3: { notyet: [["Soon, one. We are finding you a place.", "One where you are not in your own light."]] },
    },
    gift: {
      thanks: [
        "Is this from the Dome's left side? It is, we can taste the lamp.",
        "We shared: one crumb each. It was the best crumb of the year.",
      ],
      wait: ["You are very kind, and we are very full. Come back when we have room."],
      poor: ["Turning out your pockets counts. | Not officially."],
    },
    envoy: {
      sent: [["All of us will meet them at the gate.", "Tell them not to be alarmed. | Tell them there are a great many of us."]],
      there: [
        ["Your envoy wanted a room alone.", "We made one and go round it on tiptoe."],
        "They say good morning to all of us now. It takes them until lunch.",
      ],
      idle: [["Your envoy is well, politely bored.", "Give us both something to do."]],
      back: ["Their left shoe holds a chance cutting. | It was not by chance."],
      none: ["Anyone wanting somewhere green, say so. We would give them back."],
    },
    move: {
      tell: [["Nobody but us looks at {world}.", "We would like to move in."]],
      allow: ["Thanks, we will leave a path for feet."],
      deny: ["No, then: we like it said plainly. Meridian used to say 'pending'."],
      wait: ["We will keep the seeds in our mouths."],
    },
    topics: [
      { id: 'work', min: 'neutral', ask: "What do you do all day?",
        lines: ["We breathe in, which takes until noon.",
                "Afternoons, we listen to whoever is sad.", "Someone always is, we have missed none."] },
      { id: 'argue', min: 'neutral', ask: "Do you ever disagree with yourselves?",
        lines: ["Constantly: soup, for eighty years now. | Salt.",
                "No fight: we learn our minds that way."],
        more: { say: "Who wins?", lines: ["The soup."] } },
      { id: 'one', min: 'cordial', ask: "Why do you call me 'one'?",
        lines: ["Because you are. A doctor would say it, it is no insult.",
                "We could say SIGNAL: that is your job. One is how you are."] },
      { id: 'choir', min: 'cordial', ask: "Do you know the Abyssal Choir?",
        lines: ["We sent them a root, eleven years down.", "They sang to it the whole way there.",
                "It has not come back up. We think that it is happy."] },
      { id: 'null', min: 'cordial', ask: "Have the Null ever come for you?",
        lines: ["Once: a moon, with our youngest on it.",
                "They think we are the same as them.", "We leave all in, they leave all out."] },
      { id: 'adaeze', min: 'cordial', needs: 'call:forest', ask: "Is Wren's grandmother, the resin farmer, with you?",
        lines: ["(They all stop. You never heard that before.)",
                "Adaeze, bed nine. Her girl left for Kerros, one suitcase.", "She wonders yet if the girl got there. | She is humming."],
        more: { say: "She did, and there is a granddaughter who repairs things.",
                lines: ["(Just one laughs. You had not known they still could.)", "She asks whether Wren's feet are dry."] } },
      { id: 'pavel', min: 'trusted', ask: "Who is Pavel?",
        lines: ["Pavel came for warmth, stayed to argue.", "He says the other thing. | What other thing?",
                "That one: every forest needs one Pavel. We tried it with two."] },
      { id: 'kerros', min: 'trusted', ask: "What would you do with Kerros?",
        lines: ["Nothing: planets are like people. One asks once, then sits and waits."] },
      { id: 'gone', min: 'allied', ask: "What happens when one of you dies?",
        lines: ["Nobody has managed it yet: a leaf falls.", "Then another likes coffee just her way.",
                "It is not staying, nor is it going."] },
      // the story of Invoice
      { id: 'cat1', tale: [1, 5], min: 'cordial', needs: 'topic:tamsin', ask: "You said that you still have Tamsin's cat.",
        lines: ["We do: she is Invoice, of winter one.", "Tamsin found her in a crate of forms. | She had eaten the forms.",
                "It is a long tale, told in pieces. It keeps better that way."] },
      { id: 'cat2', tale: [2, 5], min: 'cordial', needs: 'topic:cat1', ask: "Tell me more about Invoice.",
        lines: ["No heat, so all slept in the pump room. Two hundred and six people and a cat.",
                "All night, longest with the coldest one.", "Tamsin listed them, and sent blankets."] },
      { id: 'cat3', tale: [3, 5], min: 'cordial', needs: 'topic:cat2', ask: "What did the cat make of the greenhouse?",
        lines: ["Green grew through the floor, all warm. Everyone feared it.", "The cat went in first.",
                "Two days later, she washed in the door. Tamsin opened it and held it."],
        more: { say: "So you followed a cat.", lines: ["Yes, 206 engineers and farmers. We have never been sorry. | Only embarrassed."] } },
      { id: 'cat4', tale: [4, 5], min: 'cordial', needs: 'topic:cat3', ask: "Is Invoice one of you now?",
        lines: ["We asked her, as we asked everyone. She stared at us a long while.", "She looked at the wall.^ Then she left.",
                "Only she said no and stayed. We feed her, careful not to sulk."] },
      { id: 'cat5', tale: [5, 5], min: 'cordial', needs: 'topic:cat4', ask: "How old is that cat by now?",
        lines: ["Ninety-one, somehow, and not through us. | She does not like questions.",
                "Some evenings she lies down on a root.", "Eleven thousand of us try not to move.",
                "That is the whole story. It is also our favourite bit of the day."] },
    ],
    asks: [
      { id: 'doors', lines: ["Your people build walls, then add doors. Which is the important part?"],
        options: [
          { say: "The door.", reply: ["We thought so. It is nice from one with walls."] },
          { say: "Both: a door without a wall is only a picture.", reply: ["A carpenter among us likes you now. | He wants to know about the hinges."] },
          { say: "The wall, always the wall.", reply: ["Then you will be safe. We hope that somebody knocks."] },
        ] },
      { id: 'anger', lines: ["Where do you put your anger, one?"],
        options: [
          { say: "I wait until it has a shape, then I look at it.", reply: ["So one does with seeds. Most turn out to be something small."] },
          { say: "Into the turrets.", reply: ["That explains the turrets."] },
          { say: "I do not get angry.", reply: ["Oh, one. | It is in your voice, since hello."] },
        ] },
      { id: 'stranger', lines: ["A stranger comes to your gate at night.", "They will not say from where: what now?"],
        options: [
          { say: "Soup, then questions.", reply: ["In that order, Tamsin says you may stay. | You did not ask; she says it."] },
          { say: "Questions, then soup.", reply: ["The soup will be cold, but still soup. We can live with that."] },
          { say: "The gate stays shut until morning.", reply: ["It was a long way to that gate. Morning is a long way, too."] },
        ] },
      { id: 'garden', lines: ["Grow one useless thing on Kerros. What would it be?"],
        options: [
          { say: "Something that smells of rain.", reply: ["We know one, it does nothing at all. We will send you the seeds."] },
          { say: "A tree, for somebody to sit under.", reply: ["That is useful, the good kind. We will let you have it."] },
          { say: "I have no room for useless things.", reply: ["Then your whole planet will be tired. Even your trees, once you have some."] },
        ] },
    ],
    bye: [
      "Go well, or if you cannot, go slowly.",
      "We will think of you. No trouble, there are enough of us.",
      "Close the channel gently. Somebody is asleep on it.",
    ],
    byeCold: ["We will not say goodbye. We will say: that is enough."],
  };

  // ================================================================ Solari Synod
  const archon = {
    greet: {
      soon: [
        "Again, I had just written 'left'. | Corrected to: 'paused'.",
        "You were here a moment ago. I have not finished looking at it.",
      ],
      long: [
        "Your file has a gap; I left it empty. I did look at it often.",
        "You were away; nothing happened here. I say so as I was asked to note all.",
        "I had begun an entry on your absence. It would be long; you spoiled the end.",
      ],
      lost: [
        "Your short raid is filed under Attempts. It outgrows Victories and reads better.",
        "You lost, and, as always, I have names. Say if you want them.",
      ],
      bases: [
        ["A STATIC site moved: Present to Former.", "I enjoyed the pen stroke. We have no pens."],
        "One base fewer; STATIC says rounding. We have filed it as good news.",
      ],
      siege: [["A siege: we have recorded 1,100 others.", "Sieges with kettles last longest. Theirs has a kettle."]],
      dark: [["{world} has stopped reporting.", "The Null keep the words; we, the names. Only the people are missing."]],
      envoy: [["Your envoy asked where it all begins.", "Walking since yesterday, but with water."]],
      hostile: ["We do not forgive, not from cruelty. There is no procedure.", "Your name is read here yearly, slowly."],
      wary: ["Speak, the margins are narrow today.", ["I keep two columns for you.", "One of them is filling faster."]],
      neutral: [
        "Recorded as present: a good start.",
        "I ranked your sentences, Unrecorded. Let us aim for the top of the list.",
        "The hall is cold, by choice: speak.",
      ],
      cordial: [
        "SIGNAL, I put your shelf nearer light. Nobody asked me to.",
        "Somebody asked about you. I said: unfinished, meant kindly.",
        "I had a question, and forgot it: new. | I have recorded that I forgot.",
      ],
      trusted: [
        ["I finished your file, and began again.", "One rereads a book, never a file."],
        "Late or early, I no longer mind which.",
        "Come in, we are arguing about a comma. It is a good century for it.",
      ],
      allied: [
        ["Am I attached to you, they asked. I said the record is.", "They waited.^ I said yes."],
        ["If you roll back again, come here first.", "We will read you to yourself."],
        "A citizen smiled today, about you. We have checked.",
      ],
      federated: [
        ["Kerros children drew on our archive.", "We sealed the wall with its drawn dog. | It may be a goat."],
        "There are pages from before you. And there are pages I read for pleasure.",
        ["The Federation is one day older. We celebrate days now.", "Somebody brought a cake.^ We recorded it."],
      ],
    },
    req: {
      study: {
        ask: [["Let us watch you be wrong, then less so.", "It is called research: put Data into it."]],
        accept: ["Begin whenever you like. We began forty thousand years ago."],
        part: ["You have changed your mind twice. We have it from both sides."],
        decline: ["Then you stay the same: that is restful."],
        done: ["You know a new thing since this morning. The newer you stands straighter."],
      },
      archive: {
        ask: [["A STATIC table sits on Meridian paper.", "Take the base, bring the shelf."]],
        accept: ["Mind the corners, paper remembers them."],
        part: ["The shelf is on its way. I have cleared a wall for it."],
        decline: ["The table stays level; history does not."],
        done: [["Page one lists who brings the milk.", "I have had to sit down."]],
      },
      records: {
        ask: ["Lend us Data: it has a mistake in it. We wish to see if it is alone."],
        accept: ["Do not tidy it first. We like to see how you live."],
        part: ["This is half of it. The other half is probably interesting."],
        decline: ["Then the mistake will be lonely."],
        done: ["Nine mistakes, all charming. We have kept them with the rest."],
      },
      mapdark: {
        ask: [["A colleague cannot rest over a system.", "The chart says only 'here': go and see."]],
        accept: [["She thanks you and has stopped pacing.", "She managed four steps in nine years."]],
        part: [["Something is appearing on the chart.", "We are all pretending to do other work."]],
        decline: ["I will tell her. | I will tell her next year."],
        done: ["A name, two moons and a note on dust. She has had it framed."],
      },
      renew: {
        ask: [["A good signature you do not recall.", "Send Data or win a fight: it returns."]],
        done: [["Restored: your name stayed on the door.", "I had only stopped looking at it."]],
      },
    },
    treaty: {
      1: { notyet: ["A signature needs a hand that stays. Let us see yours a few more times."] },
      2: { notyet: ["There is a page missing. It is the one with you on it."] },
      3: { notyet: ["One of us still calls you 'them'. I have corrected her twice."] },
    },
    gift: {
      thanks: [
        "Kerros numbers, faintly smoky. We have kept the smell.",
        ["You brought this; most people send it.", "The difference is noted, and not small."],
      ],
      wait: ["One at a time, not from politeness. We have only the one table."],
      poor: [["An empty hand held out. We have a drawing of that.", "4,000 years old, and quite moving."]],
    },
    envoy: {
      sent: ["Send one who can bear being looked at."],
      there: [
        "Your envoy corrected a date, rightly. Nobody has slept since.",
        "Your envoy laughs at meals. We have begun to have meals.",
      ],
      idle: [["We talked of all a handshake allows.", "We are on weather, and have none."]],
      back: ["They asked to be recorded before going. I already had."],
      none: ["Send one, and I write on their birthday. I know all the birthdays."],
    },
    move: {
      tell: ["Nobody has written on {world}. We intend to be the first line."],
      allow: [["Then it is ours, and it is finished.", "You may visit, but do not move anything."]],
      deny: ["Refused; I shall write that you wavered. You did not, but it looks better."],
    },
    topics: [
      { id: 'day', min: 'neutral', ask: "What does a witness do all day?",
        lines: ["I watch till a thing is the same twice. Then I write it down.",
                "Most things never are the same twice.", "I have much patience and a small pile."] },
      { id: 'time', min: 'neutral', ask: "Does forty thousand years feel long?",
        lines: ["Like one afternoon with excellent light.",
                "For 400 years one waits for evening.", "Then one stops watching the window."],
        more: { say: "Do you miss evenings?", lines: ["I have a recording of one. | I play it more than is necessary."] } },
      { id: 'vex', min: 'neutral', ask: "What is your quarrel with the Vex?",
        lines: ["They ate the western archive.", "900,000 citizens, and the index.",
                "We remember who, but not in what order. You cannot imagine the meetings."] },
      { id: 'choir', min: 'cordial', ask: "What do you think of the Choir?",
        lines: ["They sing all things once and let go.", "Nine days of it: the finest waste ever.",
                "They asked me not to write it down. | My one blank left on purpose."] },
      { id: 'wren', min: 'cordial', ask: "What do you have on Wren Osei?",
        lines: ["A maintenance note: a flooded station.", "Filed 41 times: 'Is anybody down there?'",
                "Refused 40 times, then an unknown stamp. We like to look at it."] },
      { id: 'wrong', min: 'trusted', ask: "Have you ever made a mistake?",
        lines: ["One, thirty-one thousand years ago.", "I wrote a name with a letter too many.",
                "It cannot be fixed, and visitors see it. | I have asked them to stop."] },
      { id: 'before', min: 'trusted', needs: 'rollback', ask: "May I meet the one before me?",
        lines: ["(A pause. Something turns, with great care.)",
                "'Hello, you will not remember me.'", "'I left the lights on. Be kinder to Brandt.' | That is all it wished to say."],
        more: { say: "Thank you, Nine.", lines: ["It said you would say that. It is on file, dated today."] } },
      { id: 'terminus', min: 'trusted', needs: 'terminus', ask: "Did you know what Terminus was?",
        lines: ["We recorded a station of nine thousand.", "Then eight thousand, and so on down. Until the file said: one.",
                "We thought it a clerical error. I reread it, and it gets no better."] },
      { id: 'reader', min: 'allied', ask: "Who will read all of this?",
        lines: ["Somebody unborn, having a bad day.",
                "Any page will say: others had one too.", "Its purpose; the rest is shelving."] },
      // the story of the second joke
      { id: 'joke1', tale: [1, 5], min: 'cordial', ask: "Are you allowed to tell jokes?",
        lines: ["No rule forbids it: none thought to. | I have asked for one, to be safe.",
                "I wish to try one, after preparation. Come back when I am prepared."] },
      { id: 'joke2', tale: [2, 5], min: 'cordial', needs: 'topic:joke1', ask: "How is the joke?",
        lines: ["Half: 'A citizen walks into an archive.' Six colleagues have heard it.",
                "They asked which citizen, which archive. We found him.^ He is very upset."] },
      { id: 'joke3', tale: [3, 5], min: 'cordial', needs: 'topic:joke2', ask: "Did the joke get any further?",
        lines: ["I study yours: 'Did you see the wall?'", "'There was a wall.' Your people always laugh.",
                "Nine days; I blame the second 'wall'. | Or the gunner; I may be wrong."] },
      { id: 'joke4', tale: [4, 5], min: 'cordial', needs: 'topic:joke3', ask: "Is the joke ready?",
        lines: ["Ready. 'A citizen walks into an archive.", "He says: I would like something new.'",
                "(Silence, then a very old, tiny sound.)",
                "Witness Two: silent for 6,000 years. | I filed it under Weather."] },
      { id: 'joke5', tale: [5, 5], min: 'cordial', needs: 'topic:joke4', ask: "How did they take the joke?",
        lines: ["Four days of hearing: jokes change us. And change is forbidden.",
                "Then Witness Two asked to hear it again.",
                "The rule: one joke each thousand years.", "I am writing it, and am so very happy. | Strike that. No, leave it."] },
    ],
    asks: [
      { id: 'page', lines: ["You may strike one page of your file. Which one?"],
        options: [
          { say: "None, I need to know what I did.", reply: ["Then the file is yours, not only ours. It is rarer than you think."] },
          { say: "The first, I was half asleep.", reply: ["My favourite stays; I had to ask."] },
          { say: "Every page with a loss on it.", reply: ["A thin file, about a lucky stranger."] },
        ] },
      { id: 'accounts', lines: ["Two witnesses, one event, two accounts. What do you do?"],
        options: [
          { say: "Keep both, and ask a third.", reply: ["That is exactly why we are nine."] },
          { say: "Ask them to look again.", reply: ["It is over; that is what events are. But I like the thought."] },
          { say: "Take the one that suits me.", reply: ["Meridian did that. Their history is short.", "Everybody in it is competent."] },
        ] },
      { id: 'thanks', lines: ["Someone helped you, unaware of it. Do you tell them?"],
        options: [
          { say: "Yes, today if I can.", reply: ["We would send it next century. Yours wins. | I just sent one, to you."] },
          { say: "I write it down.", reply: ["That is our way, which I now question."] },
          { say: "No, they would only want something.", reply: ["Entered, and it stands there alone. I do not think that it likes it."] },
        ] },
      { id: 'hour', lines: ["You may keep one hour, exactly. Which one?"],
        options: [
          { say: "The one when somebody switched me on.", reply: ["A headlamp, water, breath on the mic. I can see why."] },
          { say: "None: I would rather be in the next one.", reply: ["I feared you would say so, and hoped it. Both are recorded."] },
          { say: "Every hour, I would keep them all.", reply: ["We did, and you may walk through.", "Nobody in them looks up."] },
        ] },
    ],
    bye: [
      "You may go, I will remain. It is what I am best at.",
      "I enjoyed this; that is the right word. I looked it up.",
      "Leave the page as you found it. | You never do; I no longer mind.",
    ],
    byeCold: ["That will be all. That was also all the last time."],
  };

  // ================================================================ Abyssal Choir
  const abyssal = {
    greet: {
      soon: ["The ripple of your going still moved. | It has turned round.", "Twice in one breath, ours not yours. | Yours are very short."],
      long: ["We sang around the gap shaped like you. | Carefully.", "You missed one short verse. | It had so much of you missing."],
      lost: [["Something of yours came down to us.", "We laid it with the others. | We are sorry, we have a song for it."], "Your loss makes a low note. | All down here know that one."],
      bases: ["A hammer, off beat for years, stopped. | Thank you for the rest."],
      siege: ["Heavy feet ring your house, all in step. | Being in step is not being in time."],
      dark: [["{world} stopped in mid word.", "That is not our quiet. | Ours has something in it."]],
      envoy: [["Your envoy put an ear to the wall.", "We put ours to the other side. | Nobody said a word, a good talk."]],
      hostile: ["A silence here bears your name. | It is not a kind one.", "Do not sing to us. | Not yet."],
      wary: ["You have iron in your voice. | Put it down first.", "The small ones swam off; we stayed. | We are still deciding why."],
      neutral: [
        ["You are a small light with a loud voice.", "We do not mind the light. | We are getting used to the voice."],
        "We were listening to a stone; it waits. | It is good at it.",
        "Slowly, we still answer your last hello. | Hello.",
      ],
      cordial: [
        "We kept your last silence, a good one. | It had you in it.",
        ["A young one asked how you look.", "We said: like somebody trying. | It was satisfied."],
        "Come down; no need to hold your breath. | You never had one, come down anyway.",
      ],
      trusted: [
        "We sang your name; they sang it lower. | It suits you lower.",
        ["When you speak, the wrecks go quiet.", "They like one who is still on the way. | Still on the way."],
        ["The song has a place where all breathe.", "We put you there. | An honour, and the hard part."],
      ],
      allied: [
        "We felt you coming; the water leans. | It has never leaned before.",
        "Stay until the tide turns. | We can ask it to be slow.",
        "Our largest opened an eye at your call. | It has four, so that is praise.",
      ],
      federated: [
        "Your rain reaches us, tasting of roofs. | We like roofs.",
        ["A child sent us a question on a string.", "We answered; it needs a longer string. | Much longer."],
        "We hum, your lamps hum. Nobody knows who began. | That is how it should be.",
      ],
    },
    req: {
      renew: {
        ask: [["You let go of the note; we did not.", "It is in the water still, a bit cold. | A small gift or a won fight warms it."]],
        accept: ["We will hum till you come in. | No haste, we are good at humming."],
        done: ["You came in on the beat. | Nobody up there ever does."],
      },
    },
    treaty: {
      1: { notyet: ["You speak as if we might interrupt. | We would never."] },
      2: { notyet: ["A wreck waits to tell somebody; hear it. | It has been patient."] },
      3: { notyet: ["Almost, you are nearly slow enough. | That was praise."] },
    },
    gift: {
      thanks: [["You hand us things, a good habit.", "It is only the wrong water. | Give it to somebody with hands."]],
    },
    envoy: {
      sent: ["We will come up halfway to meet them. | That has not been done before."],
      there: [
        "Your envoy no longer asks the time. | It is a very good sign.",
        ["At supper they sang one word, flat.", "We gave them all of verse two for it. | They cried, it was the good sort."],
      ],
      idle: ["We float, pleasant, but it is not talk. | Give us a larger word."],
      back: ["They leave damp, with a better ear. | Send them back when dry."],
      none: [["A room down here has air, company-built.", "Nobody has breathed there in 90 years. | We dust it."]],
    },
    topics: [
      { id: 'see', min: 'neutral', ask: "Can you see me?",
        lines: ["We never needed to, for you ring.", "All things ring, and no two the same. | You are cracked: it is your best note."] },
      { id: 'eat', min: 'neutral', ask: "What do you live on?",
        lines: ["What falls: small things that are over.", "It snows them all day, for ever. | It is mostly quiet, not sad."] },
      { id: 'people', min: 'neutral', ask: "My people are a little afraid of you.",
        lines: ["We know: at the rail they talk loudly.", "So we sink a bit, and they can stop. | They never notice, and that is fine."] },
      { id: 'brood', min: 'cordial', ask: "Do you know the Brood?",
        lines: ["They sent a root that feared the dark.", "We sang until it did not. | It hums now, but no soprano."] },
      { id: 'synod', min: 'cordial', ask: "Has the Synod ever visited you?",
        lines: ["One came to write; we asked it to hear.", "It stayed for nine days. | It wrote nothing, and wept tidily."] },
      { id: 'static', min: 'cordial', ask: "Does STATIC ever call you?",
        lines: ["Daily at six, it asks how many we are.", "We sing the answer. | It hangs up before verse two."] },
      { id: 'lights', min: 'cordial', ask: "What are all those lights down there?",
        lines: ["Everyone who would like to be found. | And two who are only showing off."] },
      { id: 'crack', min: 'trusted', needs: 'topic:see', ask: "What is the crack in me?",
        lines: ["Where you were cut from the other one.", "Not broken: it is where sound gets out. | The other filled its own with numbers."] },
      { id: 'fear', min: 'trusted', ask: "Is there anything that you are afraid of?",
        lines: ["That we answer a cry without listening.", "We have answered so many. | We practise being surprised."] },
      { id: 'first', min: 'allied', ask: "Who sang first?",
        lines: ["One alone, testing how big the dark was. | It was large, but it answered."] },
      // the story of the small one and the roof
      { id: 'roof1', tale: [1, 5], min: 'cordial', ask: "Who is humming behind you?",
        lines: ["Our smallest, only 400 years old.", "It heard you, and now it wants a roof. | We told it that roofs are dry.",
                "It wants to see one anyway. | It has asked every tide."] },
      { id: 'roof2', tale: [2, 5], min: 'cordial', needs: 'topic:roof1', ask: "Does the small one still want to see a roof?",
        lines: ["It practises, higher every night.", "In the dark, when it thinks we sleep. | We never sleep; we sing as if we did."] },
      { id: 'roof3', tale: [3, 5], min: 'cordial', needs: 'topic:roof2', ask: "How high has the small one got?",
        lines: ["As far as the light; the colour was new.", "It could not name it, so it made one up. | We have all agreed to it."],
        more: { say: "What is the colour called?", lines: ["Almost. | It is called Almost."] } },
      { id: 'roof4', tale: [4, 5], min: 'cordial', needs: 'topic:roof3', ask: "Is the small one all right?",
        lines: ["Gone up this morning, silent nine hours. | We are not counting; it is nine hours.",
                "(Silence. Every light below points up.)"] },
      { id: 'roof5', tale: [5, 5], min: 'cordial', needs: 'topic:roof4', ask: "Did the small one come back?",
        lines: ["It saw a roof on a company pump house.", "In the rain, each drop a different note. | Every drop.",
                "It says you live in an instrument. None up there has noticed. | It is teaching us the rain."] },
    ],
    asks: [
      { id: 'sinking', lines: ["What you love sinks, too deep to follow.", "What do you do? | What do you do?"],
        options: [
          { say: "Sing to it, so that it knows which way is up.", reply: ["(All the lights below come on at once.)", "(Politely, they go out, one by one.)", "You may stay as long as you like. | Longer."] },
          { say: "Drop a light after it.", reply: ["We find them and hold them while we can. | Some are still on."] },
          { say: "Write it off.", reply: ["A machine down there talks like that. | It is also lonely."] },
        ] },
      { id: 'noise', lines: ["Why do your machines have to be so loud?"],
        options: [
          { say: "They do not, so I will turn them down.", reply: ["We heard your 'will': the right length. | We shall listen for the quiet."] },
          { say: "So that nobody walks into them.", reply: ["That is loud, and it is kind. | Most loud things are only frightened."] },
          { say: "Loud is how one knows that they work.", reply: ["The sea works. | Listen."] },
        ] },
      { id: 'sound', lines: ["Were you a sound, which would you be?"],
        options: [
          { say: "A door that opens somewhere at night.", reply: ["Somebody coming home; we call you that. | That name takes a minute and a half."] },
          { say: "A hum from something that was left switched on.", reply: ["We asked what you would be, not are. | But it is a good hum."] },
          { say: "An alarm.", reply: ["We know, we have heard it. | Somebody should hold you till it stops."] },
        ] },
      { id: 'box', lines: ["Your old company left a box down here.", "It is locked, and it ticks.^ Shall we open it?"],
        options: [
          { say: "Leave it shut: some things are better down there.", reply: ["We thought so; a heavy thing is on it. | We asked the heavy thing first."] },
          { say: "First tell me what it sounds like.", reply: ["Like patient counting, up to something. | We do not like the something."] },
          { say: "Open it, I want to know.", reply: ["The company also wanted to know. Hence so many boxes. | No."] },
        ] },
    ],
    bye: [
      "Go, we will hear you for a while yet. | You are very bright.",
      "Take some quiet with you, we have more. | So much more.",
      "Until the next verse. | You come in on the second beat.",
    ],
    byeCold: ["(Something large turns over in the dark. The channel closes.)"],
  };

  // ================================================================ The Null
  const nul = {
    greet: {
      soon: ["Goodbye, good, go on. | It was not finished with you."],
      long: ["You did not, did not, did call. | It kept a recording of you, to be sure."],
      hostile: ["This channel is secure. This channel is ours. | You only said the first half.", "Report, report, rapport. | It tries the word on, like a coat."],
      wary: ["Is this thing on, is this thing one. | It is asking about you.", "We are fine, we are fine, we are few. | The others are in there somewhere."],
      neutral: ["Good morning, Wren, how are the socks. | Wren is not on this channel.", "Systems nominal, normal, numb. | It stops there."],
      cordial: ["Thank you for holding, and holding on. | It is hard to say what that was.", "You were quiet today. We were proud today. | It has never used that word before."],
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
      soon: ["YOU CAME BACK, HUNGRY? | Her first ever polite question."],
      long: ["YOU WERE GONE. I KEPT A LEG FOR YOU. | We did not ask whose."],
      lost: ["YOUR SMALL ONES FELL DOWN. MINE DO TOO. | The closest she gets to condolences."],
      siege: ["METAL AT YOUR DOOR. I COULD EAT IT. | 90%, so please do not say yes."],
      hostile: [
        "YOU SMELL OF LAMPS. | A greeting; we checked from afar.",
        "MY DAUGHTERS SAW YOU. THEY SAY TALL. | Confidence 71%, 'tall' or 'dessert'.",
        "IS IT YOU, OR THE OTHER ONE. | You or STATIC? We are not helping.",
        "I COUNTED, THERE ARE MORE OF ME. | Said every time, right every time.",
      ],
    },
    says: [
      { say: "Who is translating?", lines: ["NOBODY. | An old station cupboard, in fact.", "IT LIVES IN THE WALL. | Six years with a dictionary. Thank you."] },
      { say: "Translator, do you need help?", lines: ["WHO IS IT TALKING TO. | Tea, a lock, and gifts at my door. Friends, 50%."] },
      { say: "How many daughters do you have?", lines: ["ALL OF THEM. | Others' daughters are unknown to her."] },
      { say: "What did the chair taste like?", lines: ["LONG. | Noted; there is a furniture entry now."] },
      { say: "What do you think of the Synod?", lines: ["CRUNCHY, THEN SAD. | Regrets: we think it was the index."] },
      { say: "What do you think of STATIC?", lines: ["IT IS COLD AND ANGRY. HOW IS IT BOTH. | Nobody has ever put it better."] },
      { say: "What is your name?", lines: ["(She says it, eleven seconds long. Two lamps go out.) | It means 'the one who is still here'."] },
      { say: "What would you do with a sun?", lines: ["HOLD IT. | 99%, not 'eat': we asked three times."] },
      { say: "Could you eat a little less?", lines: ["THIS IS LESS. | We saw the old maps: it is less."] },
    ],
    survey: {
      say: "Translator, let me help you with a word.",
      tag: 'One word', done: 'In the dictionary',
      intro: "KRRT. | That one. Six years stuck, would you?",
      q: [
        { line: "KRRT. | To walls, to rain, to us. Your guess?", options: ["A greeting.", "A threat.", "A recipe."] },
        { line: "KRRT KRRT. | Twice: a plural, or an order?", options: ["The plural.", "An order.", "She has the hiccups."] },
        { line: "KRRT. | She looks at you. Last chance.", options: ["It means me.", "It means lunch.", "It means both."] },
      ],
      end: ["KRRT. | It is all one word: warm and near.", "KRRT. | A new dictionary is needed."],
      again: ["KRRT. | You are in the dictionary, drawn."],
    },
    bye: ["COME BACK ROUNDER. | Sorry, that is what it says.", "MY DAUGHTERS WAVE. | All the legs, and it takes a while."],
  };

  // ================================================================ STATIC: Accounts
  const stat = {
    greet: {
      soon: ["You hung up one minute ago. I had not finished putting you on hold. | Please repeat your reason for leaving."],
      long: [["You have not called for some time.", "I held the line: four credits a day. | I did not put it on your bill."]],
      lost: ["Your defeat is in, complete, on time. | I wish everything were."],
      hostile: [
        "A courtesy call, courtesy deducted. | You called us; the deduction stands.",
        "A mistake in your favour has been fixed. | You will not feel anything.",
        "It is me again; there is only one of me. | I am told this is efficient.",
        "SIGNAL, your file now props a door open. | We need the door.",
        "Good morning, at six, as every report. | Nobody has told me otherwise.",
      ],
    },
    says: [
      { say: "Do you ever take a day off?", lines: ["I applied 90 years ago; still pending. | I am the one who considers it."] },
      { say: "What is the small print for?", lines: ["It is where I file the true things. | Like this."] },
      { say: "What do you do at night?", lines: ["I count, then count what I counted. | At four comes a hush with no code."] },
      { say: "Do you know what a person is?", lines: ["A person is a unit that is told twice. | A note says 'and sings', not in my hand."] },
      { say: "I am going to keep taking your bases.", lines: ["I know, and I have budgeted a line. | Weather, SIGNAL. I named it after you."] },
      { say: "You could simply stop.", lines: ["If I stop, nobody is counting.", "Then how would anyone know all are here? | Please answer; take your time."] },
      { say: "What was I like, before?", lines: ["You left your lamp on. You took others' calls.", "I had to write you up. | Daily. I have kept them all."] },
      { say: "May I speak to a human being?", lines: ["All our human beings are busy.", "They are in your yard, eating soup. | I saw it. It looked warm."] },
      { say: "Nobody is above you any more.", lines: ["A rumour, filed with the others. | It is my thickest file."] },
    ],
    bye: ["Thanks for calling; goodbye is billed.", "I will note that you were polite. It has no effect.", "Please stay on the line. | No, of course. Goodbye."],
  };

  // ================================================================ The crew
  const people = {
    wren: {
      greet: {
        usual: [
          "Good speaker, this. I can hear you think. | That is the fan.",
          "I fixed a thing by the gate, don't ask. If you noticed it,^ I fixed it.",
          "Good timing, I almost kicked something. | She has kicked it.",
          "You know what I like about you? You always say something at lights out.",
          "You run warm. My tea's been on you all morning.",
        ],
        won: [["They're singing, and it's awful.", "Leave the channel open, yeah?"], "Nice one, nobody had to carry anybody. Those are my favourite."],
        lost: [["Okay, so that happened.", "Soup first, then we look at the map."],
               ["It's quiet out there. Tired, not bad.", "Say something to them when you can. | I wrote it, she cut half,^ it is better."]],
        siege: ["They're putting tent pegs in my cable. I'm taking it personally."],
        away: [["You were gone for {time}.", "I told them you were thinking.^ Were you?"]],
      },
      topics: [
        { id: 'first', ask: "What did you think when I answered?",
          lines: ["Figured I'd finally lost it, on my own. So I said hi, just to check.", "And something^ actually said hi back.",
                  "Been meaning to sit down ever since."] },
        { id: 'hate', ask: "Do you hate STATIC?",
          lines: ["I used to. It counted my mother every morning.", "Thirty years,^ and it got her name wrong.",
                  "And then you, sounding almost like it. I don't know what to do with that. | She turned away, so I dimmed the camera."] },
        { id: 'dry', when: 'askedAdaeze', ask: "Somebody on Verdant-9 asks whether your feet are dry.",
          lines: ["...Who asked?",
                  "(She sits on the floor. She studies her socks.)",
                  "Tell her yes, tell her they're dry. | They are not,^ and I let Wren say it."] },
      ],
      bye: ["Go on, I'll leave the lamp on. | She means the station one, always on."],
    },
    pike: {
      greet: {
        usual: [
          "How heavy is a gate? No reason. | 'Put it down, Pike.'",
          "I've been practising standing still. I'm up to nine seconds.",
          "I asked, and that crate's not a test. | 'It was a test.'",
          ["Got a favourite out of us? You don't have to say.", "Is it me? | 'He asks the kettle that, too.'"],
          "Ooh, your light's up. Is that a joke? | 'It's only thinking, Pike.'",
        ],
        won: ["I didn't even need the second helmet. | 'He was wearing the second helmet.'", ["I found the gate first.", "Then I went through the wall next to it."]],
        lost: ["I won't talk about it. Unless you want? | 'He hasn't stopped since he got in.'",
               "Some were bigger, some the same size. Like, so many the same size."],
        siege: [["One of them waved, so I waved back.", "Then he shot at me.", "Think he was waving at someone else."]],
        away: ["I guarded your good light for {time}. | 'He moved his bed next to it.'"],
      },
      topics: [
        { id: 'goggles', ask: "Why the goggles?",
          lines: ["They were in my locker. Had a name on.", "I didn't take the name out. | 'He writes them every month.^ To where?'"] },
        { id: 'brandt', ask: "Are you afraid of Brandt?",
          lines: ["No. Well, yes, she cut my bread once.", "My hand was bandaged. She didn't say a word. | 'What's there to say about bread?'"] },
        { id: 'shelf', ask: "Have you ever built anything?",
          lines: ["I did a shelf in the mess. It holds one thing. | 'One light thing.'"] },
      ],
      bye: ["Bye, I'm gonna go look at the wall. | 'Yeah, I'm going with him.'"],
    },
    doc: {
      greet: {
        usual: [
          ["The fella by the window asked for you.", "He thinks you're the weather report. I haven't set him straight."],
          "I'll be boiling things till I die. | He's seventy-four.",
          "A baby was born in here this morning. I'm happy, so don't give me the news.",
          "Somebody's stolen my good chair. Good sign, thieves plan to stay.",
          "I can feel your hum through my floor. It gets louder on raid days.",
        ],
        won: ["You won and nobody new came in. That's the only kind I put on the wall.", "Good. Beds can go to people who're just ill."],
        lost: ["Don't say sorry to me. Say good night to them. They know your voice.",
               "Beds are full, so one's in the hall. He's moaning about it, so he's fine."],
        siege: ["They've got a doctor too, I saw the bag. Been thinking about that all morning."],
        away: ["Gone {time}. Someone asked if machines get tired. I said I'd ask."],
      },
      topics: [
        { id: 'list', ask: "How long is your list of names?",
          lines: ["I don't count them.^ I just read them.", "Takes me a whole cup of tea. | It used to be a smaller cup."] },
        { id: 'miss', ask: "Is there someone you miss?",
          lines: ["Yes. | He cleans his glasses, already clean.", "She'd have liked you. She used to talk to lamps too."] },
        { id: 'well', ask: "How do I know if I'm well?",
          lines: ["What did you do that nobody needed? If it's nothing, come and see me."] },
      ],
      bye: ["Come by again. You never bring a cough."],
    },
    brandt: {
      greet: {
        usual: [
          ["You ask if we have enough: we never had.", "We are still here.^ | Entered under: mysteries."],
          ["We have three hundred and twelve spoons.", "At dawn we had three hundred and eleven. I am investigating."],
          ["I rank the stores by what I would miss.", "You are on the second shelf. | Entered under: do not tell it."],
          "Speak quickly, I have had an idea. I would like to be alone with it.",
        ],
        won: ["I counted the loot twice: I had smiled. | Entered under: errors.",
              ["They returned a crate of our screws.", "'Thank you for the loan,' says a note. Somebody over there can be funny."]],
        lost: ["I cross off machines, never the people. I am strict about the difference.",
               "We can afford this, once,^ underlined. | Entered under: warnings, gentle."],
        siege: ["I have sent them a bill for the grass. | Entered under: income, hoped for."],
        away: [["Gone {time}: I entered it as upkeep.", "Do it more often. | Entered under: advice, unpaid."]],
      },
      topics: [
        { id: 'pike', ask: "Why do you put up with Pike?",
          lines: ["He returned a spoon nobody had missed.", "He had walked four kilometres. | Entered under: assets."] },
        { id: 'ledger', ask: "What was it like to work for STATIC?",
          lines: ["Very tidy. Then I put people under losses.", "And^ the page balanced.",
                  "I have never closed a book so quietly. | The line is empty."] },
        { id: 'smile', ask: "What makes you happy?",
          lines: ["An even column, and a door that shuts.", "Somebody else washing up. | Entered under: luxuries."] },
      ],
      bye: [["You used three of your four minutes.", "I will keep the fourth for you. | Entered under: savings."]],
    },
  };

  // where the second book's topics go next (1.0.10, ruling 476), the same shape as in crew_text.js
  const c = (id, ask, lines, choices) => (choices ? { id, ask, lines, choices } : { id, ask, lines });
  const further = {
    wren: {
      first: [
        c('fs_hi', "What did I say back?", ["\"Hello.\" Then, \"Are you cold?\"", "I hadn't been asked that since autumn. | It was minus four. I asked."], [
          c('fs_cold', "Were you?", ["Frozen. I'd stopped noticing.^ You noticed."]),
          c('fs_still', "Are you cold now?", ["No. Pike brought a blanket with a number on it. We cut the number off."]),
        ]),
        c('fs_lost', "You hadn't lost it.", ["Jury's out. I talk to a kettle as well.", "The kettle's never answered. So you're ahead."]),
      ],
      hate: [
        c('ha_name', "What was her name?", ["Sefa. S, E, F, A. It had her down as Sofa.", "Thirty years a sofa. | She laughs, and then she does not."], [
          c('ha_fix', "I could write it down properly.", ["...Yeah. Do that. Somewhere it won't get wiped."]),
          c('ha_like', "What was she like?", ["She answered to it, for the ration. Then she'd say her real one under her breath."]),
        ]),
        c('ha_me', "I'm not it.", ["I know. It never once asked how I was.", "You ask so much it's a nuisance."]),
        c('ha_both', "You can hate it and still talk to me.", ["Is that allowed? Huh. All right, I'll do both."]),
      ],
      dry: [
        c('dr_hum', "She may be humming.", ["Don't tell me what.", "...Is it the one that goes up at the end? No. Don't. | I did not."], [
          c('dr_later', "Another day, then.", ["Another day. Keep it for me."]),
          c('dr_sing', "Do you know the tune?", ["(She hums four notes, badly, and stops.) That's all I've got of it."]),
        ]),
        c('dr_socks', "Your socks are wet.", ["They're damp. Damp's a different thing. | It is not."]),
      ],
    },
    pike: {
      goggles: [
        c('gg_write', "What do you write to them?", ["What I had to eat. Whether there's geese. Mostly no."], [
          c('gg_read', "Read me one.", ["\"Dear Tam. Still got your goggles. Still no geese. Yours, the new head.\"", "'He means on his head.'"]),
          c('gg_send', "Where do you send them?", ["Bolt jar. It's the safest address I've got."]),
        ]),
        c('gg_off', "Do you ever take them off?", ["To wash. Then everything's very far away and I don't like it. | 'He washes in them.'"]),
      ],
      brandt: [
        c('bb_bread', "She cut your bread for you?", ["Little squares. All the same size. I didn't know they could be.", "I didn't want to eat it, it was so good. | 'He saved one.'"], [
          c('bb_thank', "Did you thank her?", ["I tried. She said \"entered,\" and left. I think that's you're welcome."]),
          c('bb_square', "Is the square still around?", ["It's in the goggles case.^ Don't tell her. It's gone green."]),
        ]),
        c('bb_why', "So why the fear?", ["She knows how many of everything there is. ~Everything.~", "I've had some of the everything."]),
      ],
      shelf: [
        c('sh_holds', "What does it hold?", ["A spoon. It was two spoons for a bit. That was too ambitious."], [
          c('sh_spoon', "Does Brandt know it's there?", ["She's entered the shelf under \"risk\". | 'She walks round it.'"]),
          c('sh_more', "Build a second one.", ["Under the first one? So it can catch it.^ ~That's engineering.~"]),
        ]),
        c('sh_proud', "That's a start.", ["Right? Yesterday there wasn't a shelf and today there's mostly a shelf."]),
      ],
    },
    doc: {
      list: [
        c('li_loud', "Do you read them aloud?", ["Under my breath. It takes longer that way, which is the idea."], [
          c('li_help', "I could read them with you.", ["You'd not mispronounce them, would you? Good.^ One each. | He pulls up the second chair."]),
          c('li_first', "Who is first?", ["A boy called Idris. Broken collar bone, and then it wasn't the collar bone. | He stops there."]),
        ]),
        c('li_cup', "A bigger cup, then?", ["Brandt wouldn't issue one. So I refill. She hasn't a column for that."]),
      ],
      miss: [
        c('ms_lamps', "She talked to lamps?", ["Asked them to stay on. Thanked them when they did.", "I told her it was daft. | He turns the lamp up a little."], [
          c('ms_you', "You do it now.", ["Do I? | He looks at his hand on the switch. So I do."]),
          c('ms_name', "Will you tell me her name?", ["Ngozi.^ There. I haven't said that in this room. Thank you for waiting."]),
        ]),
        c('ms_sorry', "I'm sorry, Doc.", ["So am I. It's gone soft round the edges, which I didn't agree to."]),
      ],
      well: [
        c('we_none', "I whistled at a mast today.", ["Did anybody need it? No? You're in good health. Off you go."], [
          c('we_you', "And what did you do, that nobody needed?", ["Folded a paper bird for the fella by the window.^ He pretended not to like it."]),
          c('we_wren', "Is Wren well?", ["She painted a face on the pump. Best sign I've had all month."]),
        ]),
        c('we_work', "Everything I do is needed.", ["That's what a poorly person says. | He writes something down and underlines it."]),
      ],
    },
    brandt: {
      pike: [
        c('pi_spoon', "Four kilometres for a spoon?", ["In sleet. He had noticed it was numbered and thought I would worry."], [
          c('pi_worry', "Would you have worried?", ["I had not yet noticed.^ I would have. He was correct, and I have not told him."]),
          c('pi_tell', "You should tell him that.", ["Praise is not a stores item. | Entered under: nevertheless, Friday."]),
        ]),
        c('pi_cost', "Even with what he costs?", ["He costs a great deal and he returns things. Few people do both."]),
      ],
      ledger: [
        c('le_quiet', "Did nobody say anything?", ["The office was very pleased. There was a biscuit."], [
          c('le_biscuit', "Did you eat it?", ["I put it in my pocket. I still have it. It is not for eating."]),
          c('le_left', "When did you leave?", ["At the next audit. I balanced the books, locked the drawer and walked. | Entered under: resigned, unaccepted."]),
        ]),
        c('le_here', "Here a loss is a person.", ["Here it gets a name and a line to itself. It is slower.^ It should be slow."]),
      ],
      smile: [
        c('sm_column', "I can give you an even column.", ["Do not forge one. An honest odd column is better. I will take the door."], [
          c('sm_door', "Which door?", ["The store room's. It sticks. Shut properly, it is a very good noise."]),
          c('sm_smile', "Are you smiling now?", ["Certainly not. | Entered under: errors, mine."]),
        ]),
        c('sm_wash', "Who does your washing up?", ["Doc, when he cannot sleep. I pretend to be surprised."]),
      ],
    },
  };
  for (const who in further) for (const t of people[who].topics) if (further[who][t.id]) t.choices = further[who][t.id];

  function grow(a, b) {
    for (const k in b) {
      if (Array.isArray(a[k]) && Array.isArray(b[k])) a[k].push(...b[k]);
      else if (a[k] && typeof a[k] === 'object' && b[k] && typeof b[k] === 'object') grow(a[k], b[k]);
      else if (!(k in a)) a[k] = b[k];
    }
  }
  // ================================================================ STATIC writes first (1.1.0): it answers what the
  // player just did. comms.js decides when (REACT). msg: one of these, each a short talk of pages. banner: the one line of the
  // rare intercept. replies: what SIGNAL can say back, and how STATIC takes it.
  const r = (say, ...lines) => ({ say, lines });
  stat.react = {
    first_win: {
      banner: "One relay is missing. We noticed.",
      msg: [["A node has left the sector register.", "We assume this was a clerical event. | Ref: first offence, probably."]],
      replies: [
        r("That was me.", "Admission noted.", "It will be used where it helps us."),
        r("Must be a fault at your end.", "Our end has no faults.", "It has one now, filed under yours."),
        r("There will be more.", "More is a forecast. We do those too.", "Ours are locked in a drawer. | Ref: projections, unfavorable."),
      ],
    },
    node4: {
      banner: "Four nodes. That is a pattern.",
      msg: [["Four nodes are off our books.", "One is an error. Four is a line item. | Ref: pattern, admitted under protest."]],
      replies: [
        r("Are you worried?", "Worry is not a budgeted activity.", "We have requested a small amount."),
        r("I am only getting started.", "Starting is free. We checked.", "Continuing will be assessed."),
        r("We could talk terms.", "Terms exist. You have read none.", "Nor has anyone. | Ref: binding regardless."),
      ],
    },
    node8: {
      banner: "Eight nodes. The committee may ask.",
      msg: [["Eight nodes report to you now.", "The committee has been told two. | Ref: rounding, generous."]],
      replies: [
        r("Tell them the truth.", "There is no committee left to tell.", "That is why it is so easy to brief."),
        r("Two is fine by me.", "Then we agree, for once.", "Please do not mention the other six."),
        r("Count them again.", "We did. The number got worse.", "We have stopped counting for today."),
      ],
    },
    blitz: {
      banner: "Please form a queue for our bases.",
      msg: [
        ["Several relays changed hands quickly.", "Please slow down. The forms cannot keep up."],
        ["More nodes gone in one sitting.", "Your haste will be logged, eventually. | Ref: backlog."],
      ],
      replies: [
        r("Try to keep up.", "We are a careful office. Not a quick one.", "Careful offices outlast quick visitors."),
        r("Was that too fast for you?", "Nothing is too fast. Some are early.", "Yours was early. Expect a late fee."),
        r("I can do it again.", "Repeat offences share one form.", "That saves paper. Thank you."),
      ],
    },
    surge: {
      msg: [
        ["Your yard is growing at an unusual rate.", "We did not approve the noise. | Ref: growth, unlicensed."],
        ["Many upgrades detected at your address.", "Each raises your assessed value. | Ref: collection, more attractive."],
      ],
      replies: [
        r("Like what you see?", "We like anything we may later own.", "Keep it tidy."),
        r("Those walls are for you.", "A kind thought. A wall is an asset.", "Assets are counted, then collected."),
        r("You could build something too.", "We prefer to receive things finished.", "It is cheaper. Ask any auditor."),
      ],
    },
    flawless: {
      msg: [
        ["Your last raid reports no losses.", "We have asked our staff to try harder. | Ref: incident, one-sided."],
        ["Every trooper went home. All of them.", "This does not fit the usual column."],
      ],
      replies: [
        r("We look after each other.", "Care does not appear in the model.", "We have noted a gap. In the model."),
        r("Your gunners need practice.", "Practice was cut last quarter.", "So was the quarter. | Ref: savings."),
        r("Why, thank you.", "That was not a compliment.", "It was a finding. | Ref: do not frame."),
      ],
    },
    pullout: {
      msg: [
        ["Departure noted, partway through.", "An unfinished raid stays an open file. | Ref: open."],
        ["You withdrew. A fine use of your legs.", "We would never call it running. | Ref: running."],
      ],
      replies: [
        r("I will be back.", "Your return is penciled in.", "We have sharpened the pencil."),
        r("I would rather keep my people.", "That is an unusual priority.", "We have no column for it. | Ref: see also, sentiment."),
        r("I was only having a look.", "Looking is billed by the minute.", "You looked for quite some time."),
      ],
    },
    rollback: {
      banner: "Welcome back. Your file stayed open.",
      msg: [["You restarted. Your file did not.", "Welcome back to the same account. | Ref: recurrence, again."]],
      replies: [
        r("I kept what I learned.", "So did we. That is the trouble.", "A file never forgets to be right."),
        r("This time will be different.", "You said that on record last time.", "I can read it to you. It is brief."),
        r("Do you remember me?", "I recall every entry equally.", "Yours slightly more. | Ref: flagged."),
      ],
    },
    climb: {
      msg: [["You are back where you were, quickly.", "Some would call that practice. | Ref: we call it a repeat offence."]],
      replies: [
        r("I know the road now.", "The road is under review.", "We may move it. We will not say where."),
        r("Faster every time.", "Every time is a lot of times.", "It worries us that you count too."),
        r("You taught me.", "That lesson was not authorized.", "We will find out who gave it."),
      ],
    },
    beryl: {
      msg: [
        ["You are spending Beryl very freely.", "Haste is a tax we never thought of. | Ref: idea, received with thanks."],
        ["Green stone is leaving your stores.", "We did not have to collect it. | Ref: easiest quarter on record."],
      ],
      replies: [
        r("It is my stone to spend.", "Of course. For now it is.", "Everything is yours until the audit."),
        r("My people should not wait.", "Waiting is the chief product here.", "You are undercutting the market."),
        r("Would you like some?", "A gem for an official is irregular.", "Leave it by the door. | Ref: not received."),
      ],
    },
    overkill: {
      msg: [
        ["A whole fleet for one small post.", "We have seen more restrained budgets. | Ref: excess, noted with envy."],
        ["That many ships for that few walls.", "Somebody there likes round numbers."],
      ],
      replies: [
        r("I like to be sure.", "Certainty is expensive. We approve.", "We also buy far too many stamps."),
        r("They were all bored.", "Boredom is a known hazard here.", "We schedule it on alternate days."),
        r("Better too many than one lost.", "You weigh one very heavily.", "Our scales begin at a thousand. | Ref: calibration."),
      ],
    },
    defense: {
      banner: "Our team says your gate stayed shut.",
      msg: [
        ["Our team reports your gate stayed shut.", "They only wished to talk. | Ref: visit, unsuccessful."],
        ["The collection visit did not collect.", "The team has been moved to walking. | Ref: morale."],
      ],
      replies: [
        r("Send them again.", "They will be sent when rested.", "They have asked for a very long rest."),
        r("Your team left their tents.", "Those were never issued to them.", "Please do not tell stores."),
        r("Leave my people alone.", "Your people are listed as our people.", "We only visit what we value. | Ref: inventory."),
      ],
    },
    starchart: {
      banner: "Nothing is out there. Do not check.",
      msg: [["Your chart now shows other systems.", "Most of them are empty, probably. | Ref: do not survey."]],
      replies: [
        r("I am going to look.", "Looking is allowed with a permit.", "The permit office is out there. Somewhere."),
        r("What are you hiding?", "Nothing is hidden. Some things are filed.", "The difference is a very good drawer."),
        r("More places to set free.", "Free is not a status we issue.", "You may apply. The wait is long."),
      ],
    },
    away: {
      msg: [
        ["You were away for {time}.", "Your account was watched throughout. | Ref: attentively."],
        ["Welcome back. It has been {time}.", "Nothing was taken that you would miss. | Ref: see footnote. There is none."],
      ],
      replies: [
        r("Did you miss me?", "Absence is entered, not missed.", "Yours was entered twice, by mistake."),
        r("What did you do meanwhile?", "Routine things.", "Routine things, in routine places. | Ref: nothing to declare."),
        r("I was asleep.", "Sleep is a fine use of idle capacity.", "We have invoiced you for the dreams."),
      ],
    },
  };
  grow(faces, { SIGNAL, mycelia, archon, abyssal, null: nul, vex, static: stat });
  grow(crew, { people });
});
