import { auraPage }         from "./aura.js";
import { dashboardPage }    from "./dashboard.js";
import { habitsPage }       from "./habits.js";
import { journalPage }      from "./journal.js";
import { linesPage }        from "./lines.js";
import { loginPage }        from "./login.js";
import { onboardingPage }   from "./onboarding.js";
import { reflectionsPage }  from "./reflections.js";
import { settingsPage }     from "./settings.js";
import { treasuryPage }     from "./treasury.js";
import { yearlyMirrorPage } from "./yearly_mirror.js";
import { wrappedPage }      from "./wrapped.js";

// Note: bookmarks + mindlab routes removed (dead UI, never reachable outside
// ⌘K). Their page files and backend API endpoints are kept intact.
export const pages = {
  login:          loginPage,
  onboarding:     onboardingPage,
  dashboard:      dashboardPage,
  aura:           auraPage,
  habits:         habitsPage,
  lines:          linesPage,
  journal:        journalPage,
  reflections:    reflectionsPage,
  treasury:       treasuryPage,
  settings:       settingsPage,
  yearly_mirror:  yearlyMirrorPage,
  wrapped:        wrappedPage,
  reset:          () => import('./reset.js'),
};
