// Gen-Z Meme Roast engine for all 8 emotions across Tamil, English, Hindi, Telugu, Malayalam, Korean & Global
// Links open live YouTube meme clips/shorts and Instagram meme reel tags safely without ripping copyrighted media.

const MEME_PACKS = {
  Tamil: {
    Sad: {
      template: 'Vadivelu "Enna Koduma Saravanan Idhu" Vibe',
      friendly: [
        'Bro love failure aa? Azhathaa, avanga online la irukaanga aana un life la ila 💔 Headphones podu, VibeWave paathukkum.',
        'Unakku heart break aagala da, just character development arc start aayirukku 🌧️ Oru Yuvan / Anirudh track podu!'
      ],
      savage: [
        'Seen zone la 6 hours wait pannitu ipo sad song kekkuriya bro? 😭 Un ex happy aa reel scroll panraanga — neeyum glow up pannu!',
        'Un phone gallery la screenshots delete panra velai irukku, aana first indha song kelu da machi 💀💔'
      ],
      stats: [['Delulu Level', 91], ['Seen-Zone Pain', 98], ['Glow-Up Loading', 62]],
      ytQuery: 'tamil love failure vadivelu comedy meme shorts',
      igTag: 'tamillovefailurememes'
    },
    Happy: {
      template: 'Santhanam "Vibe Check Passed" Energy',
      friendly: [
        'Ayyo semma mood la irukka pola! Indha energy ah waste pannama oru mass kuthu podalam ☀️🔥',
        'Main character energy detected! Road la nadandhaa BGM automatic ah varum pola 😎'
      ],
      savage: [
        'Ivlo happy aa irukka — exam cancel aachaa illa crush reply pannacha? 👀 Don’t jinx it, song podu!',
        'Oru naal happy aa irundha podhum, adutha naal assignment pending. Adhukkulla dance aadidu da 😂🔥'
      ],
      stats: [['Main Character', 94], ['Rizz Energy', 88], ['Stress Level', 9]],
      ytQuery: 'tamil happy vibe comedy meme vadivelu santhanam shorts',
      igTag: 'tamilvibememes'
    },
    Angry: {
      template: 'Vadivelu "Kaipulla" / Rajini Mass Mode',
      friendly: [
        'Cool down bro, BP yethikaatha! Mass track podu, energy ah gym / comeback mode ku maathu 🔥',
        'Yaaru da unna trigger pannanga? First indha beat kelu, apram pesalaam 💪'
      ],
      savage: [
        'Un mind la "Vaa thalaiva" BGM odudhu, aana real life la amma "thanni bottle fill pannu" nu solraanga 😭🔥',
        'Villain arc start pannalama bro? Illa first headphone potu chill aaguriya? 💀'
      ],
      stats: [['Mass Aura', 97], ['Patience Left', 12], ['Comeback Meter', 89]],
      ytQuery: 'tamil angry comedy meme vadivelu goundamani shorts',
      igTag: 'tamilmassmemes'
    },
    Calm: {
      template: '90s Ilaiyaraaja Rainy Terrace Vibe',
      friendly: [
        'Nimmadhiya irukka pola! Tea/coffee eduthuko, fan speed 2 podu, indha vibe enjoy pannu ☕🌿',
        'No drama, no overthinking, pure peace. Today’s trophy goes to your brain 🧘'
      ],
      savage: [
        'Ivlo calm aa irukka naa nambave illa… pending work ellam marandhutiya bro? 😅🌿',
        'Peaceful vibe nu sollitu night 2 AM ku overthinking start pannatha machi!'
      ],
      stats: [['Inner Peace', 93], ['Drama Level', 7], ['Overthinking', 31]],
      ytQuery: 'tamil chill lofi rain aesthetic meme shorts',
      igTag: 'tamilchillvibes'
    },
    Neutral: {
      template: 'Classic "Aama Illa Terila" NPC Mode',
      friendly: [
        'Mood confuse aa irukka? No worries — chinna beat pota automatic ah vibe set aagum ☁️🎧',
        'Just cruising through the day! Let’s turn neutral into legendary.'
      ],
      savage: [
        'Bro un life ippo loading screen la stuck aayirukku போல 😐 Pick a vibe, don’t be an NPC today!',
        '"Enna panradhu nu theriyala" club president neethaane? Indha mix podu!'
      ],
      stats: [['NPC Mode', 76], ['Vibe Pending', 68], ['Potential', 100]],
      ytQuery: 'tamil relatable comedy meme shorts',
      igTag: 'tamilmemes'
    },
    Surprised: {
      template: 'Senthil / Goundamani "Ennadhu Idhu?!" Moment',
      friendly: [
        'Plot twist alert! Good surprise naa kuthu podu, shock naa chill track kelu ✨',
        'Life just dropped a sudden BGM moment — roll with it!'
      ],
      savage: [
        'Enna da aachu? Salary credit aachaa illa crush "bro" nu sollitaangala? 😭✨',
        'Your jaw literally hit the floor — quick soundtrack to recover!'
      ],
      stats: [['Plot Twist', 99], ['Brain Lag', 84], ['Hype Meter', 91]],
      ytQuery: 'tamil plot twist shock comedy meme vadivelu shorts',
      igTag: 'tamilfunnymemes'
    },
    Fearful: {
      template: 'Late Night "Deadline / Amma Call" Alert',
      friendly: [
        'Tension aagatha bro — deep breath edu, safe & comforting tracks irukku 🌙',
        'Whatever happens tomorrow, right now let the music guard your peace.'
      ],
      savage: [
        'Phone la 3 missed calls from Amma vibe aa? 😭 Pray pannitu indha soothing track kelu bro!',
        'Sunday night 11:55 PM panic energy detected 💀 Calm track podu, escape aagalaam.'
      ],
      stats: [['Panic Level', 82], ['Amma Call Fear', 95], ['Courage Loading', 74]],
      ytQuery: 'tamil tension comedy meme vadivelu shorts',
      igTag: 'tamilrelatablememes'
    },
    Disgust: {
      template: '"Cringe Max" Santhanam Side-Eye',
      friendly: [
        'Bad vibe detected! Cleanse your ears immediately with elite Tamil & global tracks 🍃',
        'Block the noise, mute the drama — fresh palette reset incoming.'
      ],
      savage: [
        'Yaaro unna cringe reel tag pannitaanga pola 🤢 Here’s emergency ear-bleach music!',
        'Side-eye level 1000. Indha playlist podu, aura restore aagidum.'
      ],
      stats: [['Cringe Meter', 96], ['Aura Loss', 0], ['Reset Speed', 99]],
      ytQuery: 'tamil cringe reaction comedy meme shorts',
      igTag: 'tamildankmemes'
    }
  },
  English: {
    Sad: {
      template: 'Pedro Pascal Laughing-Then-Crying Energy',
      friendly: [
        'Sending virtual tissues & elite sad bangers 💔 Feel it, heal it, glow up next.',
        'It’s okay to have a 2 AM window-seat movie moment. Soundtrack queued 🌧️'
      ],
      savage: [
        'Checking their Instagram story from a burner account again? Put the phone down & hit play 😭💔',
        'Bro got left on "delivered" and immediately opened the heartbreak playlist. Valid tbh.'
      ],
      stats: [['Delulu Level', 93], ['Texts Sent', 0], ['Glow-Up Arc', 71]],
      ytQuery: 'funny heartbreak meme relatable genz shorts',
      igTag: 'heartbreakmemes'
    },
    Happy: {
      template: 'Leonardo DiCaprio Toast / Main Character Walk',
      friendly: [
        'Certified good-vibes era! Turning your mood up to 110% ☀️',
        'Sun is out, playlist is stacked, zero drama allowed today.'
      ],
      savage: [
        'Enjoy this dopamine spike before Monday remembers your name 😂🔥',
        'Main character energy so loud the neighbors can hear your headphones.'
      ],
      stats: [['Main Character', 96], ['Aura Points', 100], ['Stress', 4]],
      ytQuery: 'happy vibe genz funny meme shorts',
      igTag: 'vibememes'
    },
    Angry: {
      template: 'Elmo Fire / Villain Arc Unlocked',
      friendly: [
        'Channel that heat into unstoppable focus. Heavy bass ready 🔥',
        'Take a deep breath — or scream along to rap/rock. Both count.'
      ],
      savage: [
        'You’re 1 minor inconvenience away from your villain arc. Let’s score it properly 💀🔥',
        'That email definitely could’ve been a 3-word text. Here’s rage fuel.'
      ],
      stats: [['Villain Aura', 98], ['Patience', 5], ['Gym PR Energy', 95]],
      ytQuery: 'villain arc angry funny meme shorts',
      igTag: 'angrymemes'
    },
    Calm: {
      template: 'Capybara Unbothered in Hot Spring',
      friendly: [
        'Unbothered, hydrated, thriving in your peaceful lane 🌿☕',
        'No notifications, just warm melodies and slow breathing.'
      ],
      savage: [
        'Acting super zen while 14 overdue tasks stare at you from the corner 😌🌿',
        'Capybara energy unlocked — nothing can touch you (except Wi-Fi dropping).'
      ],
      stats: [['Unbothered', 95], ['Zen Level', 91], ['Chaos', 11]],
      ytQuery: 'chill capybara peace meme shorts',
      igTag: 'chillmemes'
    },
    Neutral: {
      template: 'Loading Screen Cat Stare',
      friendly: [
        'Mid-day limbo? Let one great track decide the rest of your vibe ☁️',
        'Smooth background groove to kick things into motion.'
      ],
      savage: [
        'Running on 2% battery and iced coffee vibes today 😐 Pick a mood, bestie.',
        'Brain is currently buffering at 480p. Music incoming.'
      ],
      stats: [['Battery', 24], ['NPC Energy', 73], ['Vibe Potential', 99]],
      ytQuery: 'relatable genz bored npc meme shorts',
      igTag: 'genzmemes'
    },
    Surprised: {
      template: 'Surprised Pikachu / Plot Twist Boom',
      friendly: [
        'Plot twist energy! Let’s match that spark with electric drops ✨',
        'Did not see that coming — here’s the instant hype soundtrack.'
      ],
      savage: [
        'Did life just drop an unskippable plot twist? Shock value 100/10 ✨😱',
        'Your internal Vine Boom sound effect just broke the speakers.'
      ],
      stats: [['Plot Twist', 97], ['Vine Boom', 100], ['Hype', 88]],
      ytQuery: 'plot twist shocked meme shorts',
      igTag: 'plottwistmemes'
    },
    Fearful: {
      template: 'Sweating Jordan Peele / 11:59 PM Deadline',
      friendly: [
        'Deep breaths. You’ve survived 100% of your scary days so far 🌙',
        'Cozy, grounding tracks queued to quiet the noise.'
      ],
      savage: [
        'Is it a ghost or just tomorrow’s 9 AM presentation? 😭 Calm tracks activated.',
        'Overthinking olympics gold medalist right here — exhale & press play.'
      ],
      stats: [['Anxiety Tab', 88], ['Survival Rate', 100], ['Peace Loading', 69]],
      ytQuery: 'overthinking anxiety funny meme shorts',
      igTag: 'overthinkingmemes'
    },
    Disgust: {
      template: 'Side-Eye Dog / Certified Cringe Alert',
      friendly: [
        'Zero tolerance for bad vibes. Fresh musical palate cleanser ready 🍃',
        'Hit reset and let only top-tier tracks near your ears.'
      ],
      savage: [
        'Bombastic side eye. Criminal offensive side eye. Ear bleach queued 🤢✨',
        'Someone definitely just sent you a voice note over 4 minutes long.'
      ],
      stats: [['Side-Eye', 99], ['Cringe Tolerance', 0], ['Taste Level', 100]],
      ytQuery: 'side eye cringe reaction meme shorts',
      igTag: 'reactionmemes'
    }
  },
  Hindi: {
    Sad: {
      template: 'Arijit + Akshay "Tera Kaata Hai" Meme',
      friendly: [
        'Bhai dil toota hai? Koi na, Arijit sir + headphones = instant healing 💔🌧️',
        'Yaadein heavy hain aaj, thoda feel kar le — kal se comeback pakka.'
      ],
      savage: [
        'Online rehke bhi reply nahi diya? Bhai ab Arijit sunega ya gym join karega? 😭💔',
        'Moye moye moment ho gaya bro… chill kar, playlist sambhaal legi!'
      ],
      stats: [['Moye Moye', 95], ['Seen-Zone Pain', 99], ['Comeback', 70]],
      ytQuery: 'hindi sad love failure comedy meme shorts',
      igTag: 'hindisadmemes'
    },
    Happy: {
      template: 'Hera Pheri "Paisa Hi Paisa" Vibe',
      friendly: [
        'Mast mood hai boss! Full party tracks ready hain ☀️🔥',
        'Aaj toh full hero entry wali feeling aa rahi hai 😎'
      ],
      savage: [
        'Itna khush mat ho bhai, nazar lag jayegi — chalo pehle dance kar lete hain 😂🔥',
        'Crush ne "hmm" ke jagah "haha" bhej diya kya? Vibe check passed!'
      ],
      stats: [['Swag Level', 96], ['Khushi Meter', 92], ['Tension', 5]],
      ytQuery: 'hindi hera pheri happy meme shorts',
      igTag: 'hindimemes'
    },
    Angry: {
      template: 'Mirzapur "Gussa Control" Energy',
      friendly: [
        'Shaant ho ja bhai, power energy ko rap/mass beats pe nikaal 🔥',
        'Apna time aa raha hai — bass drop ke saath reset!'
      ],
      savage: [
        'Andar se Kaleen Bhaiya wali vibe, bahar se mummy bol rahi "sabzi leke aa" 😭🔥',
        'Thoda gussa bacha ke rakh bhai, traffic baaki hai abhi!'
      ],
      stats: [['Attitude', 97], ['Patience', 9], ['Bass Drop', 99]],
      ytQuery: 'hindi mirzapur angry meme shorts',
      igTag: 'bollywoodmemes'
    },
    Calm: {
      template: 'Chai + Barish + 90s Kumar Sanu Vibe',
      friendly: [
        'Ek cup chai aur shaant geet — zindagi set hai ☕🌿',
        'No noise, just pure sukoon mode activated.'
      ],
      savage: [
        'Sukoon ke naam pe saare kaam kal pe daal diye na? Classic move bhai 😌🌿',
        'Itna calm mat ban, group chat miss kar dega!'
      ],
      stats: [['Sukoon', 95], ['Chai Need', 88], ['Drama', 6]],
      ytQuery: 'hindi chai rain chill meme shorts',
      igTag: 'hindichillvibes'
    }
  },
  Telugu: {
    Sad: {
      template: 'Brahmanandam Heartbreak Expression',
      friendly: [
        'Badha padaku mawa! Manchi feel-good melody vinukunte set aipothundi 💔🌧️',
        'Heart break kadhu mawa, idi nee mass comeback interval bang!'
      ],
      savage: [
        'Seen lo petti story pedthunnara? Phone pakkana petti headphones pettuko mawa 😭💔',
        'Nuvvu sad songs vinte avaru raru, kaani DSP / Sid Sriram feel matram guarantee!'
      ],
      stats: [['Heartbreak', 92], ['Mawa Support', 100], ['Comeback', 77]],
      ytQuery: 'telugu brahmanandam love failure meme shorts',
      igTag: 'telugumemes'
    },
    Happy: {
      template: 'Allu Arjun "Thaggede Le" Mass Vibe',
      friendly: [
        'Super vibe mawa! Full mass beats tho celebrate cheyyi ☀️🔥',
        'Aaj full hero entry mood lo unnav!'
      ],
      savage: [
        'Inta happy unnav enti mawa — attendance shortage poyinda? 😂🔥',
        'Taggede le vibe! Dance floor ready!'
      ],
      stats: [['Mass Aura', 97], ['Vibe Meter', 94], ['Tension', 8]],
      ytQuery: 'telugu happy mass comedy meme brahmanandam shorts',
      igTag: 'telugufunnymemes'
    }
  },
  Malayalam: {
    Sad: {
      template: 'Salim Kumar / Sreenivasan Sad BGM Vibe',
      friendly: [
        'Saramilla machane — oru nalla melody kettaal ellam set aavum 💔🌧️',
        'Mazha + headphones = healing guaranteed.'
      ],
      savage: [
        'Avarde seen-zone pain aano? Oru strong chaya kudichittu ee paattu kelkku machane 😭💔',
        'Premam level feel aanu, pakshe climax nannakki edukkam!'
      ],
      stats: [['Sad BGM', 94], ['Chaya Needed', 96], ['Glow-Up', 72]],
      ytQuery: 'malayalam salim kumar sad love failure meme shorts',
      igTag: 'malayalammemes'
    },
    Happy: {
      template: 'Dileep / Jagathy Full On Vibe',
      friendly: [
        'Pwoli mood aanallo! Full energy beats ready ☀️🔥',
        'Aaraanu ippo hero? Nee thanne!'
      ],
      savage: [
        'Ithra santhosham nallathallallo machane — ennaalum adipoli vibe! 😂🔥',
        'Full pwoli mood — volume kooti vekk!'
      ],
      stats: [['Pwoli Level', 98], ['Vibe', 94], ['Stress', 6]],
      ytQuery: 'malayalam happy comedy meme troll shorts',
      igTag: 'trollmalayalam'
    }
  },
  Korean: {
    Sad: {
      template: 'K-Drama Rainy Bus Stop Scene',
      friendly: [
        'Your personal K-drama OST moment has arrived 💔🌧️ Take a breath, better episodes ahead.',
        'Cue the slow-motion umbrella scene — soft healing Korean tracks ready.'
      ],
      savage: [
        'Main character crying in Episode 8 energy — except there’s no rich CEO holding an umbrella 😭💔',
        'Gwenchana… gwenchana… actually no, press play first!'
      ],
      stats: [['K-Drama Feels', 99], ['Umbrella Chances', 12], ['OST Healing', 95]],
      ytQuery: 'kdrama sad gwenchana funny meme shorts',
      igTag: 'kdramamemes'
    },
    Happy: {
      template: 'K-Pop Encore Stage Energy',
      friendly: [
        'Full idol comeback energy today! Lightstick up ☀️✨',
        'Zero skips, maximum dopamine K-pop mix queued.'
      ],
      savage: [
        'Practicing choreography in front of the mirror like you’re headlining Seoul Music Bank 😂✨',
        'Bias wrecked your whole schedule — enjoy the happy tracks!'
      ],
      stats: [['Idol Energy', 97], ['Dance Break', 93], ['Stress', 4]],
      ytQuery: 'kpop happy funny meme reaction shorts',
      igTag: 'kpopmemes'
    }
  }
};

export function getMemeRoast({ mood = 'Happy', language = 'Tamil', mode = 'savage', variant = 0 }) {
  const cleanMood = mood.charAt(0).toUpperCase() + mood.slice(1).toLowerCase();
  const langKey = MEME_PACKS[language] ? language : 'English';
  const entry = MEME_PACKS[langKey]?.[cleanMood]
    || MEME_PACKS.English?.[cleanMood]
    || MEME_PACKS.English.Happy;

  const lines = mode === 'friendly' ? entry.friendly : entry.savage;
  const line = lines[Math.abs(variant) % lines.length] || entry.savage[0];
  const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(entry.ytQuery)}`;
  const igUrl = `https://www.instagram.com/explore/tags/${encodeURIComponent(entry.igTag)}/`;

  return {
    mood: cleanMood,
    language: langKey,
    line,
    template: entry.template,
    stats: entry.stats,
    ytUrl,
    igUrl,
    mode
  };
}
