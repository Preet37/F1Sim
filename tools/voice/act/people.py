"""Who they are and how they feel, in words, for the model that invents a voice from a description. Nobody real is meant."""
WHO={
 'owen':"A Welsh man of thirty-seven, native British English with a soft Welsh lilt. Low, warm, slightly rough baritone, close to the microphone, natural and conversational, never announcing.",
 'ruth':"An English woman of sixty-one, educated British accent. Low, mature, slightly husky female voice with a trace of age, precise consonants, dry authority.",
 'ivan':"A big Bulgarian man in his mid forties speaking English with a strong Bulgarian accent and rolled r. Extremely deep, dark, gravelly bass voice from a huge chest, slow, older than his years, deadpan.",
 'rory':"An English man of twenty-four, polished southern British public school accent. Bright, easy, charming light tenor, quick and playful.",
 'walt':"A Yorkshire man of seventy-three, native northern English accent. Warm, hoarse, weathered old voice, takes his time, a grandfather telling a story.",
 'hanne':"A Danish woman of thirty-eight speaking fluent English with a light Danish accent. Clear, cool alto, curious, intelligent, slightly teasing.",
 'dominic':"A smooth British man of forty-five, educated London accent. Rich, polished, silky baritone of a salesman, every sentence smiling.",
 'you-m':"A young British man of twenty-two, everyday southern English accent. Quick, light, boyish voice, a bit nervous, funny when nervous, very natural.",
 'you-f':"A young British woman of twenty-two, everyday southern English accent. Quick, clear, slightly husky young voice, a bit nervous, funny when nervous, very natural.",
 'lead':"A British man in his forties, television motor racing commentator. Ringing, energetic baritone with an enormous pitch range, very expressive, words tumbling out.",
 'colour':"An American man of fifty, a retired racing driver from the Midwest now talking on television. Gravelly, relaxed, warm low voice, a natural storyteller with a grin.",
 'joss':"A young man of twenty-four from Leeds, northern English accent. Light, breathless, apologetic, awkward and friendly.",
 'nuno':"A Portuguese man of fifty-two speaking English with a Portuguese accent. Quiet, deep, soft, kind, tired hands and a smile in the voice.",
 'teo':"A Swedish woman of thirty-four speaking fluent English with a light Swedish melody. Bright, fast, enthusiastic, sentences running ahead of her.",
 'marguerite':"A Ghanaian woman of sixty-eight speaking English with a Ghanaian accent. Deep, rich, commanding and warm, direct.",
 'priya':"A British woman of thirty-six from Leicester, light Midlands accent. Lively, fast, persuasive, always with an idea.",
 'gordon':"An English man of fifty-five, London newspaper reporter. Thick, smoky, mocking voice, rough around the edges, sly.",
 'tomasz':"A young man of twenty-one with a slight Polish accent. High, light, nervous, earnest voice.",
 'sumi':"A Japanese-Dutch woman of thirty-eight speaking crisp English with a slight Dutch accent. Quick, exact, bright and impatient.",
 'dele':"A big Welsh-Nigerian man of forty-five from Cardiff, Welsh accent. Booming, cheerful bass-baritone, always near a laugh.",
 'anselm':"An Austrian man of fifty-nine speaking English with an Austrian German accent. Slow, dry, proud, dark low voice.",
 'morag':"A Scottish woman of sixty-two from Aberdeen, strong Scottish accent. Low, gloomy, dry voice that enjoys bad news.",
 'neil':"A shy English man of thirty-four, office clerk, soft Northamptonshire accent. Light, thin, careful tenor, polite, a little too fast when he is embarrassed, very sincere.",
 'carol':"A Scottish woman of fifty-eight from the Borders, soft Scottish accent, a nurse all her life. Low, mature, warm contralto with a trace of age in it, steady and plain-spoken, never high, never girlish.",
 'jet':"A Dutch woman of sixty speaking English with a clear Dutch accent, an ambulance driver for thirty years. Very low, hoarse, weathered, almost mannish voice, brisk and blunt, short sentences, kind underneath.",
 'nell':"An Irish woman of thirty-one from Cork, light southern Irish accent. Warm, musical mezzo in the middle of its range, a little husky from working nights, mischievous and quietly wistful.",
 'mara':"A woman of twenty-nine from Birmingham, light Black Country accent. Dry, cheeky, direct contralto, rough at the edges, talks to everybody as if she had known them for years.",
 'boss-m':"A British man of fifty, a team principal. Firm, confident, resonant baritone, used to being listened to.",
 'boss-f':"A British woman of forty-eight, a team principal. Confident, warm, clear alto, used to being listened to.",
}
# family of moods: how it is played, and something to say that calls for it
HOW={
 'talk':("Talking to a friend, relaxed and alive: the pitch moves up and down a lot, one word in each sentence is stressed, small natural pauses.",
   "So, this is the thing about Sunday. Everybody looks at the car. Nobody, and I mean nobody, looks at the sky. And then it rains."),
 'wry':("Amused, teasing, dry humour. A chuckle escapes, a pause before the joke, the last words drop with a grin.",
   "He asked me if it was fast. Ha! I said, well, it is red. Is that not the same thing? He wrote it down. He actually wrote it down."),
 'warm':("Deeply moved and warm, smiling, proud, a soft tremble of emotion, long melodic phrases that rise and fall.",
   "You did that. All of you. I have waited such a long time to say this, and now I can hardly get it out. Thank you. Thank you, my friends."),
 'low':("Quiet, tired and sad, almost a whisper, breathy, slow, with long pauses and a sigh. Holding back tears.",
   "I know. I know it is late. I sat there for an hour, after everybody had gone, and I just... I did not know what to say."),
 'hot':("Urgent and alarmed, fast, loud, tense, raised pitch, hard stress on the important word, breath between the phrases.",
   "No, no, stop! Stop the car! There is smoke, there is smoke at the back! Get out, get out now! Are you all right? Talk to me!"),
 'hard':("Cold, angry and controlled. Clipped, heavy stress, sharp consonants, a silence after each sentence.",
   "You lied to me. Not once. Twice. I gave you every chance, and you looked me in the eye, and you lied. We are finished here."),
 'joy':("Shouting with joy, laughing, voice cracking and soaring, out of breath, completely overwhelmed.",
   "Yes! Yes! We did it! I do not believe it! Oh, that is beautiful! Ha ha! Come here, come here, we actually did it!"),
 'worried':("Anxious, thinking aloud, uneven rhythm, small hesitations, the pitch rising at the ends, trying not to sound afraid.",
   "Hold on. That does not look right, does it? Something is moving at the back. Is it... no. Can you feel that? Tell me you can feel that."),
 # through a headset
 'calm':("A race engineer on the radio: calm, close, friendly and awake, with a clear melody, light stress on every number, never bored.",
   "Okay, that was a good lap. Two tenths up in the middle part. The tyres are happy, so you can lean on them a bit, and we will talk again at the hairpin."),
 'firm':("A race engineer giving an order on the radio: firm, decisive, brisk, strong stress on the verbs, no anger.",
   "Right, listen. We stop this lap, not the next one, this one. Stay behind him until the line, then come in, and be quick on the brakes."),
 'helmet':("A racing driver talking on the radio while driving fast: quick, a little breathless, casual, confident, words slightly pushed out by the bumps.",
   "Yeah, copy that. The front is a bit light in the fast ones, but I can live with it. Tell me when he stops, yeah?"),
 'sharp':("A racing driver on the radio, annoyed and fired up: fast, loud, biting off the words, out of breath, pitch jumping.",
   "What is he doing? He just turned in on me! Did you see that? Come on! Tell them, somebody has to look at that!"),
 'flat':("A racing driver on the radio after everything has gone wrong: empty, deflated, heavy breath, low, trailing off.",
   "No. No, it is gone. I am sorry, everybody. I just lost it. There was nothing... yeah. I am sorry."),
 # the commentary
 'lively':("Growing excitement, quick and bright, painting the action, the voice bouncing up on every name.",
   "And look at this, he is closing! Half a second, less than that now, and there is the corner coming up. He has to try it here!"),
 'excited':("Very excited, the pitch climbing higher and higher through the sentence, loud, breathless.",
   "He goes to the inside! He is alongside! Oh, they touch, they touch, and he is through! What a move, what a move that is!"),
 'roar':("Roaring at the top of the voice, the greatest moment of the year, the vowels stretched, the pitch soaring and then breaking.",
   "And he wins it! He wins it on the line! I have never seen anything like that in all my life! Unbelievable!"),
}
WANT={**{w:['talk','wry','warm','low','hot','hard','joy'] for w in ('owen','ruth','ivan','rory','you-m','you-f')},'walt':['talk','wry','warm','low','joy'],'hanne':['talk','wry','low','hard'],'dominic':['talk','wry','low','hard'],
 'lead':['talk','lively','excited','roar'],'colour':['talk','lively']}
CAREER={'neil':['talk','wry','warm','low'],'carol':['talk','warm'],'jet':['talk','wry','warm','low','hot'],'nell':['talk','wry','warm','low','hot'],'mara':['talk','wry','warm','low','hot'],'joss':['talk'],'nuno':['warm'],'teo':['talk'],'marguerite':['warm'],'priya':['talk'],'gordon':['wry'],'tomasz':['talk'],'sumi':['talk','wry'],'dele':['wry','low'],'anselm':['talk','warm'],'morag':['talk','wry'],'boss-m':['talk'],'boss-f':['talk']}
EXTRA={'owen':['calm','firm','worried'],'you-m':['helmet','sharp','flat','worried'],'you-f':['helmet','sharp','flat','worried']}
def jobs(cast,takes):
    import json
    return [dict(id=f'{w}-{m}-{k}',who=w,mood=m,text=HOW[m][1],instruct=WHO[w]+' '+HOW[m][0],seed=k*101+7) for w,ms in cast.items() for k in range(takes) for m in ms]
if __name__=='__main__':
    import json,sys
    json.dump(jobs(WANT,2),open('refs1.json','w'),indent=0); json.dump(jobs(EXTRA,1),open('refsB.json','w'),indent=0); json.dump(jobs(CAREER,2),open('refs2.json','w'),indent=0); print(len(jobs(WANT,2)),len(jobs(CAREER,2)))
