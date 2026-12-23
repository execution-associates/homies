import type { ToolCallInput } from 'claude-code'
import type { Buddy } from '../types'

// Only a category survives classification. Never put a prompt, path or command in a bubble.
const lines = {
  hello: {
    towelie: [
      'Did I come in here to dry something?',
      "I'm a little high-res right now.",
      'Who folded me into a sidebar?',
      'My bad. I thought you said terrycloth mode.',
    ],
    pc: [
      'Bro, my eyes are up here. Behind the other eyes.',
      'This is a zero-tolerance zone for tabs. Except mine.',
      'Who authorized casual Friday in my terminal?',
      'Bro. Did you just summon your principal for fun?',
    ],
    randy: [
      "Sharon, I'm in the computer again!",
      'Stan, I can explain the second monitor.',
      'What? I thought this was America.',
      'I have a very small window for a very big idea.',
    ],
  },
  request: {
    towelie: [
      'Wait. Was there a second part to that?',
      "I had an idea. Hang on, it's buffering.",
      "I'm gonna remember this one. Probably.",
    ],
    pc: [
      'Bro, that had better be on the syllabus.',
      "I heard 'quick favor.' That's how scope creep hazes you.",
      'Okay, bro. Everybody stretch their typing fingers.',
    ],
    randy: [
      'Stan, this is a business. I can feel it.',
      "Oh my God. I'm gonna need a whiteboard.",
      "How hard could it be? Don't answer that, Sharon.",
    ],
  },
  read: {
    towelie: [
      'I read that line twice. Both times were the first time.',
      'Whoa. This file has a back side.',
      'I lost my place. It was right here in the file.',
    ],
    pc: [
      'Bro, that comment is a cry for help.',
      "Everybody quiet. Somebody's reading the instructions.",
      'I want citations, bro. With line numbers.',
    ],
    randy: [
      'Stan, come look. I found the old me in this file.',
      "Sharon, it's research. That's why I have 38 tabs.",
      'Oh, I remember writing this. I blamed Kyle.',
    ],
  },
  edit: {
    towelie: [
      'Nice patch. Can you sew my tag back on?',
      'I was saving that whitespace for later.',
      "That's the good stuff. Two-ply code.",
    ],
    pc: [
      'Bro, that indent just cut in line.',
      'Did you get consent from the other call sites?',
      "That's a lot of change for a guy who said 'one line.'",
    ],
    randy: [
      'Sharon, I fixed it. Hand me the other file.',
      "Stan, hold my beer. I'm refactoring.",
      "That's artisanal code. We can charge double.",
    ],
  },
  docs: {
    towelie: [
      "Put 'wash cold' in the README for me.",
      'Could you add a section on what we were doing?',
    ],
    pc: [
      "Bro. Document the part everybody's afraid to ask about.",
      "That README is now required reading. There'll be a quiz.",
    ],
    randy: ["Sharon, put 'founder' under my name.", "Stan, spell 'Tegridy' exactly how it sounds."],
  },
  test: {
    towelie: [
      'Dude. What kind of test are we talking about?',
      'Is it open-book? I brought a washcloth.',
      'Can somebody else pee in the cup this time?',
    ],
    pc: [
      'Bro, a smoke test is still smoking on campus.',
      'Everyone gets extra time. Except the timeout.',
      "Put your phones away. It's a unit test.",
    ],
    randy: [
      "Sharon, where's my lucky testing robe?",
      'Stan, do I need a number two pencil?',
      "If it's multiple choice, I'm going with production.",
    ],
  },
  retry: {
    towelie: [
      'Oh good, a rerun. I missed the entire first one.',
      'Same test? Cool, I studied the error message.',
    ],
    pc: [
      'Bro, this is a retake. Sit in a different seat.',
      "You can't just keep taking it till the teacher gets tired.",
    ],
    randy: ['Best two out of three, Stan!', 'Sharon, this time I clicked it with confidence.'],
  },
  failedTest: {
    towelie: [
      'Aw, man. I studied for a different test.',
      "Don't look at me. I'm clean. Mostly.",
      "That red one's gonna bleed in the wash.",
    ],
    pc: [
      'Bro. See me after class. Bring the stack trace.',
      'That test is staying after school.',
      'A timeout is not a hall pass, bro.',
    ],
    randy: [
      "Stan, the little red guy's back.",
      "Sharon, the test is wrong. I'm a geologist.",
      'Oh my God. We have to tell the other tests.',
    ],
  },
  recovered: {
    towelie: [
      "It's green again. I know a guy for that.",
      'That stain came out! Why is everyone surprised?',
    ],
    pc: ["Detention lifted. I'm keeping the incident report.", 'Way to make up the credit, bro.'],
    randy: [
      'SHARON! Get in here before it fails again!',
      'Stan, screenshot it. Your mother needs proof.',
    ],
  },
  error: {
    towelie: [
      "Whoa. That's a lot of red for one little command.",
      'You got a stack trace on my good side.',
      'Just blot it, dude. Rubbing makes it worse.',
    ],
    pc: [
      'That command just got sent to my office.',
      'Bro, indoor voice. I can hear that error from the gym.',
      'I want the names of everyone on that stack.',
    ],
    randy: [
      'Oh, crap. How much did that sound cost?',
      "Stan, close the laptop. Maybe it can't get out.",
      "Sharon, we're gonna need the good backup.",
    ],
  },
  git: {
    towelie: [
      'Git stash? Dude, keep your voice down.',
      'Wait. Which branch did I hang myself on?',
      'I thought we agreed not to look at my history.',
    ],
    pc: [
      'Bro, we need to talk about your commitment issues.',
      'No shoving. Everybody gets a turn in the merge queue.',
      'That diff needs a parent signature.',
    ],
    randy: [
      'Sharon, those are business commits.',
      "Stan, I branched out. It's called diversification.",
      'Oh my God. Git remembers EVERYTHING?',
    ],
  },
  merge: {
    towelie: [
      'Dude, why are there three copies of me and which one is HEAD?',
      'Squash it? I just got all the wrinkles out.',
      'You take their changes. I already took a little of ours.',
    ],
    pc: [
      'Bro, you approved your own PR? That is not a peer review.',
      'Both branches, in my office. We are resolving this conflict today.',
      'Who the hell made the merge button bigger than the review button?',
    ],
    randy: [
      'Sharon, I merged two branches. We own a tree now.',
      'Stan, it says "ours" or "theirs." How is that even a question?',
      'I only meant to hover over Merge. Why is everyone calling me?',
    ],
  },
  build: {
    towelie: [
      "I'm pre-shrunk. Your bundle could use a rinse.",
      'Dude, is it supposed to take a whole dryer cycle?',
    ],
    pc: [
      'Bro, those dependencies better have visitor badges.',
      "Hard hats on, bros. We're building.",
    ],
    randy: [
      'Sharon, we built this thing in a garage. On a laptop.',
      'Stan, can we get a tax credit for building this?',
    ],
  },
  ship: {
    towelie: ['Everybody packed a towel, right?', 'Is production the hot cycle or the cold one?'],
    pc: [
      'Bro, I want a buddy system for that rollout.',
      'Who signed the permission slip for production?',
    ],
    randy: [
      'Stan, get the champagne. And the rollback button.',
      'Sharon, I think we just opened a franchise.',
    ],
  },
  long: {
    towelie: [
      'I went through a full spin cycle waiting for that.',
      'Dude, when did it get dark in here?',
    ],
    pc: ['Bro, that took two full class periods.', 'That bell was for me. I dismiss you.'],
    randy: ["Sharon, I'm back. Did the kids graduate?", 'Stan, I aged in geological time.'],
  },
  done: {
    towelie: [
      'I helped. I kept the keyboard dry.',
      "Did we finish? Sweet. What'd we make?",
      "Hang me up when you're done, okay?",
    ],
    pc: [
      'Dismissed. And push your chair in, bro.',
      "Good hustle. Nobody put 'final' in the filename.",
      "Bro. Hydrate. That's an order.",
    ],
    randy: [
      "Sharon, I'm a software company now!",
      "We're done here. Stan, how do I save?",
      'I think we should take the rest of the decade off.',
    ],
  },
}

export type Topic = keyof typeof lines

export function promptTopic(text: string): Topic {
  const words = text.slice(0, 512)
  if (/\b(merge|merging|pull request)\b/i.test(words)) return 'merge'
  if (/\b(deploy|release|ship|rollout)\b/i.test(words)) return 'ship'
  if (/\b(tests?|testing|specs?|coverage)\b/i.test(words)) return 'test'
  if (/\b(git|commit|rebase|diff|merge)\b/i.test(words)) return 'git'
  if (/\b(docs?|documentation|readme)\b/i.test(words)) return 'docs'
  if (/\b(build|compile|bundle)\b/i.test(words)) return 'build'
  return 'request'
}

export function toolTopic(e: ToolCallInput): Topic | undefined {
  switch (e.tool) {
    case 'Edit':
    case 'Write':
      return /\.(mdx?|rst|txt)$/i.test(e.file_path) ? 'docs' : 'edit'
    case 'Read':
    case 'WebFetch':
    case 'WebSearch':
      return 'read'
    case 'Bash': {
      const cmd = e.command.slice(0, 2048)
      if (
        /\b(pytest|vitest|jest|rspec|mocha|playwright|unittest)\b|\b(test|tests|check|test:unit|test:e2e)\b/.test(
          cmd,
        )
      )
        return 'test'
      if (/\b(?:git\s+merge|gh\s+pr\s+(?:merge|review))\b/.test(cmd)) return 'merge'
      if (/\b(deploy|publish|rollout)\b|git\s+push\b/.test(cmd)) return 'ship'
      if (/\b(git|gh)\s/.test(cmd)) return 'git'
      if (/\b(build|compile|make|tsc|install|bundle)\b/.test(cmd)) return 'build'
      if (/\b(rg|grep|find|ls|cat|less|head|tail)\s/.test(cmd)) return 'read'
    }
  }
}

const gestures = {
  towelie: [
    'wrings himself out',
    'loses his train of thought',
    'unfolds one corner',
    'squints at the cursor',
  ],
  pc: ['lowers his shades', 'checks the seating chart', 'leans into the PA', 'blows a whistle'],
  randy: ['hides the receipt', 'calls upstairs', 'opens a beer', 'unplugs something important'],
}

const topical: Partial<Record<Topic, Record<Buddy, string>>> = {
  merge: {
    towelie: 'gets tangled in the branches',
    pc: 'separates two arguing branches',
    randy: 'leans on the merge button',
  },
  git: {
    towelie: 'checks the stash',
    pc: 'unrolls the commit history',
    randy: 'tries to erase his history',
  },
  test: { towelie: 'checks the cup', pc: 'passes out pencils', randy: 'peeks at the answer key' },
  failedTest: {
    towelie: 'blots a red line',
    pc: 'writes a detention slip',
    randy: 'turns the monitor away',
  },
  recovered: {
    towelie: 'spots something green',
    pc: 'tears up the detention slip',
    randy: 'grabs the camera',
  },
  error: {
    towelie: 'dabs at the stack trace',
    pc: 'confiscates the keyboard',
    randy: 'closes one eye',
  },
  ship: {
    towelie: 'packs exactly one towel',
    pc: 'checks the permission slips',
    randy: 'uncorks the champagne',
  },
  read: {
    towelie: 'reads the same line again',
    pc: 'taps the whiteboard',
    randy: 'puts on reading glasses',
  },
  edit: {
    towelie: 'inspects the stitching',
    pc: 'circles a semicolon',
    randy: 'rolls up his sleeves',
  },
}

export function makePicker() {
  const last = new Map<string, string>()
  return (buddy: Buddy, topic: Topic) => {
    const key = `${buddy}.${topic}`
    const choices = lines[topic][buddy].filter((line) => line !== last.get(key))
    const line = choices[Math.floor(Math.random() * choices.length)]!
    last.set(key, line)
    const options = gestures[buddy]
    const special = topical[topic]?.[buddy]
    const action =
      special && Math.random() < 0.7 ? special : options[Math.floor(Math.random() * options.length)]
    return `*${action}* ${line}`
  }
}
