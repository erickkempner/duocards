// Anki SM-2 Algorithm — faithful reproduction of Anki's scheduler
// Reference: https://docs.ankiweb.net/deck-options.html
// Source: https://github.com/ankitects/anki/tree/main/rslib/src/scheduler

// ─── Card States ────────────────────────────────────────────────────
export type CardState = 'new' | 'learning' | 'review' | 'relearning';
export type Quality = 0 | 1 | 2 | 3; // Again, Hard, Good, Easy

// ─── Default Parameters (Anki defaults) ─────────────────────────────
export const LEARNING_STEPS_MINUTES = [1, 10];          // 1min, 10min
export const RELEARNING_STEPS_MINUTES = [10];            // 10min
export const GRADUATING_INTERVAL = 1;                    // 1 day
export const EASY_INTERVAL = 4;                          // 4 days
export const STARTING_EASE = 2.5;
export const MINIMUM_EASE = 1.3;
export const EASE_AGAIN_DELTA = -0.20;
export const EASE_HARD_DELTA = -0.15;
export const EASE_EASY_DELTA = 0.15;
export const HARD_MULTIPLIER = 1.20;
export const EASY_MULTIPLIER = 1.30;
export const INTERVAL_MODIFIER = 1.0;
export const LAPSE_NEW_INTERVAL_MULTIPLIER = 0.0;        // 0% = reset
export const MINIMUM_LAPSE_INTERVAL = 1;                 // 1 day minimum after lapse
export const MAXIMUM_INTERVAL = 36500;                   // ~100 years

// ─── Result Type ────────────────────────────────────────────────────
export type AnkiResult = {
  cardState: CardState;
  interval: number;           // days (for review state)
  easeFactor: number;
  learningStep: number;       // index in learning/relearning steps
  lapses: number;
  dueDate: string;            // YYYY-MM-DD for review cards
  dueTimestamp: number;       // Unix seconds for learning/relearning cards (intra-day)
  requeueInSession: boolean;  // should card come back in current session?
  requeueDelaySecs: number;   // how many seconds until card reappears in session
};

// ─── Fuzz Factor ────────────────────────────────────────────────────
// Anki adds random variation to prevent cards from clustering
function applyFuzz(interval: number): number {
  if (interval < 2.5) return Math.round(interval);
  
  let fuzzRange: number;
  if (interval < 7) {
    // 2-6 days: fuzz = ±1 day
    fuzzRange = 1;
  } else if (interval < 30) {
    // 7-29 days: fuzz = ±ceil(interval * 0.15), min 2
    fuzzRange = Math.max(2, Math.ceil(interval * 0.15));
  } else {
    // 30+ days: fuzz = ±ceil(interval * 0.05), min 5
    fuzzRange = Math.max(5, Math.ceil(interval * 0.05));
  }

  // Random integer in [-fuzzRange, +fuzzRange]
  const fuzz = Math.floor(Math.random() * (fuzzRange * 2 + 1)) - fuzzRange;
  const result = Math.round(interval) + fuzz;
  return Math.max(1, result);
}

// ─── Constrain interval ─────────────────────────────────────────────
function constrainInterval(interval: number, minimum: number = 1): number {
  return Math.min(MAXIMUM_INTERVAL, Math.max(minimum, Math.round(interval)));
}

// ─── Due date helper ────────────────────────────────────────────────
function futureDateStr(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function futureTimestamp(seconds: number): number {
  return Math.floor(Date.now() / 1000) + seconds;
}

// ─── Core Algorithm ─────────────────────────────────────────────────

export function answerNew(quality: Quality, easeFactor: number): AnkiResult {
  // A new card is being seen for the first time → enters Learning
  return answerLearning(quality, 0, 0, easeFactor, 0);
}

export function answerLearning(
  quality: Quality,
  learningStep: number,
  currentInterval: number,
  easeFactor: number,
  lapses: number,
): AnkiResult {
  const steps = LEARNING_STEPS_MINUTES;
  const totalSteps = steps.length;

  switch (quality) {
    case 0: { // Again → back to step 0
      const delaySecs = steps[0] * 60;
      return {
        cardState: 'learning',
        interval: currentInterval,
        easeFactor,
        learningStep: 0,
        lapses,
        dueDate: futureDateStr(0),
        dueTimestamp: futureTimestamp(delaySecs),
        requeueInSession: true,
        requeueDelaySecs: delaySecs,
      };
    }
    case 1: { // Hard
      let delaySecs: number;
      if (learningStep === 0 && totalSteps >= 2) {
        // Average of first two steps
        delaySecs = Math.round(((steps[0] + steps[1]) / 2) * 60);
      } else if (totalSteps === 1) {
        // 1.5x the single step, capped at step + 1 day
        delaySecs = Math.min(
          Math.round(steps[0] * 1.5 * 60),
          steps[0] * 60 + 86400
        );
      } else {
        // Repeat current step
        delaySecs = steps[Math.min(learningStep, totalSteps - 1)] * 60;
      }
      return {
        cardState: 'learning',
        interval: currentInterval,
        easeFactor,
        learningStep, // stays on same step
        lapses,
        dueDate: futureDateStr(0),
        dueTimestamp: futureTimestamp(delaySecs),
        requeueInSession: delaySecs < 86400,
        requeueDelaySecs: delaySecs,
      };
    }
    case 2: { // Good → advance to next step
      const nextStep = learningStep + 1;
      if (nextStep >= totalSteps) {
        // Graduate! → becomes Review card
        const interval = GRADUATING_INTERVAL;
        return {
          cardState: 'review',
          interval,
          easeFactor,
          learningStep: 0,
          lapses,
          dueDate: futureDateStr(interval),
          dueTimestamp: 0,
          requeueInSession: false,
          requeueDelaySecs: 0,
        };
      }
      const delaySecs = steps[nextStep] * 60;
      return {
        cardState: 'learning',
        interval: currentInterval,
        easeFactor,
        learningStep: nextStep,
        lapses,
        dueDate: futureDateStr(0),
        dueTimestamp: futureTimestamp(delaySecs),
        requeueInSession: delaySecs < 86400,
        requeueDelaySecs: delaySecs,
      };
    }
    case 3: { // Easy → graduate immediately with easy interval
      const interval = EASY_INTERVAL;
      return {
        cardState: 'review',
        interval,
        easeFactor,
        learningStep: 0,
        lapses,
        dueDate: futureDateStr(interval),
        dueTimestamp: 0,
        requeueInSession: false,
        requeueDelaySecs: 0,
      };
    }
  }
}

export function answerReview(
  quality: Quality,
  currentInterval: number,
  easeFactor: number,
  lapses: number,
): AnkiResult {
  switch (quality) {
    case 0: { // Again → Lapse! Enter Relearning
      const newEase = Math.max(MINIMUM_EASE, easeFactor + EASE_AGAIN_DELTA);
      const newLapses = lapses + 1;
      // New interval after relearning completes
      const lapseInterval = constrainInterval(
        Math.max(MINIMUM_LAPSE_INTERVAL, currentInterval * LAPSE_NEW_INTERVAL_MULTIPLIER),
        MINIMUM_LAPSE_INTERVAL,
      );

      const relearningSteps = RELEARNING_STEPS_MINUTES;
      if (relearningSteps.length === 0) {
        // No relearning steps — go directly to review with lapse interval
        return {
          cardState: 'review',
          interval: lapseInterval,
          easeFactor: newEase,
          learningStep: 0,
          lapses: newLapses,
          dueDate: futureDateStr(lapseInterval),
          dueTimestamp: 0,
          requeueInSession: false,
          requeueDelaySecs: 0,
        };
      }

      const delaySecs = relearningSteps[0] * 60;
      return {
        cardState: 'relearning',
        interval: lapseInterval, // the interval after relearning completes
        easeFactor: newEase,
        learningStep: 0,
        lapses: newLapses,
        dueDate: futureDateStr(0),
        dueTimestamp: futureTimestamp(delaySecs),
        requeueInSession: delaySecs < 86400,
        requeueDelaySecs: delaySecs,
      };
    }
    case 1: { // Hard
      const newEase = Math.max(MINIMUM_EASE, easeFactor + EASE_HARD_DELTA);
      const rawInterval = currentInterval * HARD_MULTIPLIER * INTERVAL_MODIFIER;
      const newInterval = constrainInterval(applyFuzz(rawInterval), currentInterval + 1);
      return {
        cardState: 'review',
        interval: newInterval,
        easeFactor: newEase,
        learningStep: 0,
        lapses,
        dueDate: futureDateStr(newInterval),
        dueTimestamp: 0,
        requeueInSession: false,
        requeueDelaySecs: 0,
      };
    }
    case 2: { // Good
      const rawInterval = currentInterval * easeFactor * INTERVAL_MODIFIER;
      const newInterval = constrainInterval(applyFuzz(rawInterval), currentInterval + 1);
      return {
        cardState: 'review',
        interval: newInterval,
        easeFactor, // unchanged
        learningStep: 0,
        lapses,
        dueDate: futureDateStr(newInterval),
        dueTimestamp: 0,
        requeueInSession: false,
        requeueDelaySecs: 0,
      };
    }
    case 3: { // Easy
      const newEase = Math.min(STARTING_EASE + 1.0, easeFactor + EASE_EASY_DELTA);
      const rawInterval = currentInterval * easeFactor * EASY_MULTIPLIER * INTERVAL_MODIFIER;
      const newInterval = constrainInterval(applyFuzz(rawInterval), currentInterval + 1);
      return {
        cardState: 'review',
        interval: newInterval,
        easeFactor: newEase,
        learningStep: 0,
        lapses,
        dueDate: futureDateStr(newInterval),
        dueTimestamp: 0,
        requeueInSession: false,
        requeueDelaySecs: 0,
      };
    }
  }
}

export function answerRelearning(
  quality: Quality,
  learningStep: number,
  pendingInterval: number, // the interval that will be used when relearning completes
  easeFactor: number,
  lapses: number,
): AnkiResult {
  const steps = RELEARNING_STEPS_MINUTES;
  const totalSteps = steps.length;

  switch (quality) {
    case 0: { // Again → back to step 0
      const delaySecs = steps[0] * 60;
      return {
        cardState: 'relearning',
        interval: pendingInterval,
        easeFactor,
        learningStep: 0,
        lapses,
        dueDate: futureDateStr(0),
        dueTimestamp: futureTimestamp(delaySecs),
        requeueInSession: true,
        requeueDelaySecs: delaySecs,
      };
    }
    case 1: { // Hard → repeat current step
      const delaySecs = steps[Math.min(learningStep, totalSteps - 1)] * 60;
      return {
        cardState: 'relearning',
        interval: pendingInterval,
        easeFactor,
        learningStep,
        lapses,
        dueDate: futureDateStr(0),
        dueTimestamp: futureTimestamp(delaySecs),
        requeueInSession: delaySecs < 86400,
        requeueDelaySecs: delaySecs,
      };
    }
    case 2: { // Good → advance step or graduate back to review
      const nextStep = learningStep + 1;
      if (nextStep >= totalSteps) {
        // Graduate back to Review with the lapse interval
        const interval = Math.max(MINIMUM_LAPSE_INTERVAL, pendingInterval);
        return {
          cardState: 'review',
          interval,
          easeFactor,
          learningStep: 0,
          lapses,
          dueDate: futureDateStr(interval),
          dueTimestamp: 0,
          requeueInSession: false,
          requeueDelaySecs: 0,
        };
      }
      const delaySecs = steps[nextStep] * 60;
      return {
        cardState: 'relearning',
        interval: pendingInterval,
        easeFactor,
        learningStep: nextStep,
        lapses,
        dueDate: futureDateStr(0),
        dueTimestamp: futureTimestamp(delaySecs),
        requeueInSession: delaySecs < 86400,
        requeueDelaySecs: delaySecs,
      };
    }
    case 3: { // Easy → graduate immediately
      const interval = Math.max(MINIMUM_LAPSE_INTERVAL, pendingInterval);
      return {
        cardState: 'review',
        interval,
        easeFactor,
        learningStep: 0,
        lapses,
        dueDate: futureDateStr(interval),
        dueTimestamp: 0,
        requeueInSession: false,
        requeueDelaySecs: 0,
      };
    }
  }
}

// ─── Main Entry Point ───────────────────────────────────────────────

export function getNextState(
  cardState: CardState,
  quality: Quality,
  currentInterval: number,
  easeFactor: number,
  learningStep: number,
  lapses: number,
): AnkiResult {
  switch (cardState) {
    case 'new':
      return answerNew(quality, easeFactor);
    case 'learning':
      return answerLearning(quality, learningStep, currentInterval, easeFactor, lapses);
    case 'review':
      return answerReview(quality, currentInterval, easeFactor, lapses);
    case 'relearning':
      return answerRelearning(quality, learningStep, currentInterval, easeFactor, lapses);
  }
}

// ─── Preview Labels ─────────────────────────────────────────────────
// Returns human-readable label for what each button will do

function formatDelay(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}min`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h`;
  const days = Math.round(seconds / 86400);
  if (days === 1) return 'amanhã';
  if (days >= 365) {
    const years = +(days / 365).toFixed(1);
    return years === Math.floor(years) ? `${Math.floor(years)}a` : `${years}a`;
  }
  if (days >= 30) return `${Math.round(days / 30)}m`;
  return `${days}d`;
}

function formatDays(days: number): string {
  if (days <= 0) return 'hoje';
  if (days === 1) return 'amanhã';
  if (days >= 365) {
    const years = +(days / 365).toFixed(1);
    return years === Math.floor(years) ? `${Math.floor(years)}a` : `${years}a`;
  }
  if (days >= 30) return `${Math.round(days / 30)}m`;
  return `${days}d`;
}

export type IntervalLabels = {
  again: string;
  hard: string;
  good: string;
  easy: string;
};

export function getIntervalLabels(
  cardState: CardState,
  currentInterval: number,
  easeFactor: number,
  learningStep: number,
): IntervalLabels {
  const labels: IntervalLabels = { again: '', hard: '', good: '', easy: '' };

  if (cardState === 'new' || cardState === 'learning') {
    const steps = LEARNING_STEPS_MINUTES;
    const totalSteps = steps.length;

    // Again → step 0
    labels.again = formatDelay(steps[0] * 60);

    // Hard
    if (learningStep === 0 && totalSteps >= 2) {
      labels.hard = formatDelay(Math.round(((steps[0] + steps[1]) / 2) * 60));
    } else if (totalSteps === 1) {
      labels.hard = formatDelay(Math.round(steps[0] * 1.5 * 60));
    } else {
      labels.hard = formatDelay(steps[Math.min(learningStep, totalSteps - 1)] * 60);
    }

    // Good
    const nextStep = (cardState === 'new' ? 0 : learningStep) + 1;
    if (nextStep >= totalSteps) {
      labels.good = formatDays(GRADUATING_INTERVAL);
    } else {
      labels.good = formatDelay(steps[nextStep] * 60);
    }

    // Easy → immediate graduation
    labels.easy = formatDays(EASY_INTERVAL);

  } else if (cardState === 'review') {
    // Again → relearning step or lapse interval
    const relearningSteps = RELEARNING_STEPS_MINUTES;
    if (relearningSteps.length > 0) {
      labels.again = formatDelay(relearningSteps[0] * 60);
    } else {
      const lapseInterval = Math.max(MINIMUM_LAPSE_INTERVAL, Math.round(currentInterval * LAPSE_NEW_INTERVAL_MULTIPLIER));
      labels.again = formatDays(lapseInterval);
    }

    // Hard
    const hardInterval = constrainInterval(currentInterval * HARD_MULTIPLIER * INTERVAL_MODIFIER, currentInterval + 1);
    labels.hard = formatDays(hardInterval);

    // Good
    const goodInterval = constrainInterval(currentInterval * easeFactor * INTERVAL_MODIFIER, currentInterval + 1);
    labels.good = formatDays(goodInterval);

    // Easy
    const easyInterval = constrainInterval(currentInterval * easeFactor * EASY_MULTIPLIER * INTERVAL_MODIFIER, currentInterval + 1);
    labels.easy = formatDays(easyInterval);

  } else if (cardState === 'relearning') {
    const steps = RELEARNING_STEPS_MINUTES;
    const totalSteps = steps.length;

    labels.again = formatDelay(steps[0] * 60);
    labels.hard = formatDelay(steps[Math.min(learningStep, totalSteps - 1)] * 60);

    const nextStep = learningStep + 1;
    if (nextStep >= totalSteps) {
      const lapseInterval = Math.max(MINIMUM_LAPSE_INTERVAL, currentInterval);
      labels.good = formatDays(lapseInterval);
    } else {
      labels.good = formatDelay(steps[nextStep] * 60);
    }

    const lapseInterval = Math.max(MINIMUM_LAPSE_INTERVAL, currentInterval);
    labels.easy = formatDays(lapseInterval);
  }

  return labels;
}
