// Build-guard fixture: what a game entry does with the port. Not a test file.
import { createPlaytestFeedbackPort, PlaytestFeedbackError } from '../../../src/feedback/framebriar';

const port = createPlaytestFeedbackPort();
(globalThis as Record<string, unknown>).moonmossFeedbackProbe = [port === null ? 'none' : port.status(), PlaytestFeedbackError];
