import { Route, Switch } from 'wouter';
import { HomeScreen } from '../features/home/HomeScreen';
import { NotFoundScreen } from '../features/not-found/NotFoundScreen';
import { SettingsScreen } from '../features/settings/SettingsScreen';

export function Routes() {
  return (
    <Switch>
      <Route path="/" component={HomeScreen} />
      <Route path="/settings" component={SettingsScreen} />
      <Route component={NotFoundScreen} />
    </Switch>
  );
}
