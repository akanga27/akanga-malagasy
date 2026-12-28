import { useState } from 'react';
import { AppScreen } from './types/trading';
import { SplashScreen } from './components/SplashScreen';
import { IntroScreen } from './components/IntroScreen';
import { TradingDashboard } from './components/TradingDashboard';

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('splash');

  if (screen === 'splash') {
    return <SplashScreen onStart={() => setScreen('intro')} />;
  }

  if (screen === 'intro') {
    return <IntroScreen onStartTrading={() => setScreen('dashboard')} />;
  }

  return <TradingDashboard onOpenIntro={() => setScreen('intro')} />;
}
