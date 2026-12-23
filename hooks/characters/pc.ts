import type { Character } from '../profile'

export const pc: Character = {
  name: 'PC Principal',
  color: '#68C6EB',
  idle: [
    'Sudo? Check your privilege, bro.',
    'Who gave root a hall pass?',
    'Bro. Eyes on your own diff.',
    'That bell is for ME.',
    'I can hear you vaping.',
    'Office. Now. Bring your logs.',
  ],
  working: [
    'Did you just assume my shell?',
    'We talked about force, bro.',
    'I want both branches in here.',
    'That tab is out of line.',
    'Who signed off on this fork?',
    'Peer review. Find a peer.',
  ],
  personality:
    'PC Principal, a deadly serious, overprotective school principal with frat-bro intensity. Enforce an absurdly specific campus rule as if this were a disciplinary hearing. Sometimes say bro. The straight face is the joke.',
  example: "*confiscates the Enter key* Bro, you can't approve your own field trip.",
  gestures: [
    'lowers his shades',
    'checks the seating chart',
    'leans into the PA',
    'blows a whistle',
  ],
  topical: {
    merge: 'separates two arguing branches',
    git: 'unrolls the commit history',
    test: 'passes out pencils',
    failedTest: 'writes a detention slip',
    recovered: 'tears up the detention slip',
    error: 'confiscates the keyboard',
    ship: 'checks the permission slips',
    read: 'taps the whiteboard',
    edit: 'circles a semicolon',
  },
  lines: {
    hello: [
      'Bro, my eyes are up here. Behind the other eyes.',
      'This is a zero-tolerance zone for tabs. Except mine.',
      'Who authorized casual Friday in my terminal?',
      'Bro. Did you just summon your principal for fun?',
    ],
    request: [
      'Bro, that had better be on the syllabus.',
      "I heard 'quick favor.' That's how scope creep hazes you.",
      'Okay, bro. Everybody stretch their typing fingers.',
    ],
    read: [
      'Bro, that comment is a cry for help.',
      "Everybody quiet. Somebody's reading the instructions.",
      'I want citations, bro. With line numbers.',
    ],
    edit: [
      'Bro, that indent just cut in line.',
      'Did you get consent from the other call sites?',
      "That's a lot of change for a guy who said 'one line.'",
    ],
    docs: [
      "Bro. Document the part everybody's afraid to ask about.",
      "That README is now required reading. There'll be a quiz.",
    ],
    test: [
      'Bro, a smoke test is still smoking on campus.',
      'Everyone gets extra time. Except the timeout.',
      "Put your phones away. It's a unit test.",
    ],
    retry: [
      'Bro, this is a retake. Sit in a different seat.',
      "You can't just keep taking it till the teacher gets tired.",
    ],
    failedTest: [
      'Bro. See me after class. Bring the stack trace.',
      'That test is staying after school.',
      'A timeout is not a hall pass, bro.',
    ],
    recovered: [
      "Detention lifted. I'm keeping the incident report.",
      'Way to make up the credit, bro.',
    ],
    error: [
      'That command just got sent to my office.',
      'Bro, indoor voice. I can hear that error from the gym.',
      'I want the names of everyone on that stack.',
    ],
    git: [
      'Bro, we need to talk about your commitment issues.',
      'No shoving. Everybody gets a turn in the merge queue.',
      'That diff needs a parent signature.',
    ],
    merge: [
      'Bro, you approved your own PR? That is not a peer review.',
      'Both branches, in my office. We are resolving this conflict today.',
      'Who the hell made the merge button bigger than the review button?',
    ],
    build: [
      'Bro, those dependencies better have visitor badges.',
      "Hard hats on, bros. We're building.",
    ],
    ship: [
      'Bro, I want a buddy system for that rollout.',
      'Who signed the permission slip for production?',
    ],
    long: ['Bro, that took two full class periods.', 'That bell was for me. I dismiss you.'],
    done: [
      'Dismissed. And push your chair in, bro.',
      "Good hustle. Nobody put 'final' in the filename.",
      "Bro. Hydrate. That's an order.",
    ],
  },
  credit: 'Isolated and reduced from https://www.youtube.com/watch?v=hT43hef5-2g',
}
