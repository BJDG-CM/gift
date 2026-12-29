import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/components.css';
import '../styles/features.css';

import { render } from 'preact';
import { init } from '../data/store';
import { App } from './App';
import { watchAppearance } from './appearance';
import { startLifecycle } from './lifecycle';
import { lockIfEnabled } from './lock';
import { startRouter } from './router';

watchAppearance();
startLifecycle();
startRouter();
render(<App />, document.getElementById('app')!);
// Locking before the first gift is rendered leaves no unlocked frame.
void init(settings => lockIfEnabled(settings.lock));
