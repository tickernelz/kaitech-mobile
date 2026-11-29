import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

const routes = {
  index: () => <Text>home</Text>,
  'person/[id]': () => <Text>person</Text>,
};

const overlapNotices = [/mounted a second time/, /configured linking in multiple places/];

function quietOverlapNotices(method: 'warn' | 'error') {
  const original = console[method];
  return jest.spyOn(console, method).mockImplementation((...args: unknown[]) => {
    if (overlapNotices.some((notice) => notice.test(String(args[0])))) return;
    original(...args);
  });
}

test('the module router and navigationRef follow the newest root when an Activity relaunch unmounts the old root last', async () => {
  quietOverlapNotices('warn');
  quietOverlapNotices('error');
  const old = await renderRouter(routes);
  const relaunched = await renderRouter(routes);
  await old.unmount();

  await act(async () => {
    router.push({ pathname: '/person/[id]', params: { id: '7' } });
  });

  expect(screen.getByText('person')).toBeTruthy();
  expect(relaunched.getPathname()).toBe('/person/7');
});
