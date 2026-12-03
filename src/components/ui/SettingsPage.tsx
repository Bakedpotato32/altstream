import React from 'react';
import {FlatList, View} from 'react-native';
import {isTV} from '../../lib/tv';
import {SettingsSearchScrollView, useSettingsSearchTarget} from './SettingsSearchTarget';
import SettingsSection from './SettingsSection';
import AppText from './Text';
import {scheduleDeferredRender} from '../../lib/performance/idleWork';
import {useFloatingTabBarInset} from '../navigation/FloatingTabBarInsetContext';
import {AmbientMeshBackground} from './AmbientMeshBackground';

// React.Children does not descend into fragments: flatten them explicitly so
// platform/conditional groups do not mount a whole section as one list row.
export const flattenSettingsChildren = (children: React.ReactNode): React.ReactNode[] =>
  React.Children.toArray(children).flatMap(child =>
    React.isValidElement<{children?: React.ReactNode}>(child) && child.type === React.Fragment
      ? flattenSettingsChildren(child.props.children)
      : [child],
  );

// Row and section windowing keeps native controls outside the initial viewport
// out of the cold mount. TV retains a continuous tree for directional focus.
const SettingsPage = ({children, searchFallback}: {
  children: React.ReactNode;
  searchFallback?: Readonly<Record<string, string>>;
}) => {
  const searchTarget = useSettingsSearchTarget();
  const floatingTabBarInset = useFloatingTabBarInset();
  const [ready, setReady] = React.useState(isTV);
  React.useEffect(() => {
    if (isTV || searchTarget) return;
    // Keep native control mounts out of the navigation animation.
    return scheduleDeferredRender(() => setReady(true));
  }, [searchTarget]);
  const items = flattenSettingsChildren(children);
  if (isTV || searchTarget) {
    return (
      <View style={{flex: 1, backgroundColor: '#F8FAFC'}}>
        <AmbientMeshBackground variant="sky" />
        <SettingsSearchScrollView searchFallback={searchFallback} focusable={false} accessible={false}
          style={{flex: 1, backgroundColor: 'transparent'}}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: 40 + floatingTabBarInset, paddingTop: 20}}>
          <View style={{paddingHorizontal: isTV ? 36 : 20, maxWidth: isTV ? 940 : undefined, width: '100%', alignSelf: 'center'}}>{items}</View>
        </SettingsSearchScrollView>
      </View>
    );
  }
  const rows = items.flatMap<React.ReactNode>(item => {
    if (!React.isValidElement<{title: string; children: React.ReactNode}>(item) || item.type !== SettingsSection) return [item];
    const sectionRows = flattenSettingsChildren(item.props.children);
    return [
      <AppText
        key={String(item.key) + ':title'}
        role="labelLarge"
        style={{color: '#475569', fontWeight: '700', marginBottom: 10, marginLeft: 4}}>
        {item.props.title}
      </AppText>,
      ...sectionRows.map((child, index) => (
        <View
          key={String(item.key) + ':row:' + index}
          style={{
            overflow: 'hidden',
            backgroundColor: 'rgba(255, 255, 255, 0.78)',
            borderColor: 'rgba(255, 255, 255, 0.95)',
            borderLeftWidth: 1,
            borderRightWidth: 1,
            borderTopWidth: index === 0 ? 1 : 0,
            borderBottomWidth: index === sectionRows.length - 1 ? 1 : 0,
            borderTopLeftRadius: index === 0 ? 24 : 0,
            borderTopRightRadius: index === 0 ? 24 : 0,
            borderBottomLeftRadius: index === sectionRows.length - 1 ? 24 : 0,
            borderBottomRightRadius: index === sectionRows.length - 1 ? 24 : 0,
            marginBottom: index === sectionRows.length - 1 ? 22 : 0,
          }}>
          {child}
        </View>
      )),
    ];
  });
  return (
    <View style={{flex: 1, backgroundColor: '#F8FAFC'}}>
      <AmbientMeshBackground variant="sky" />
      <FlatList
        style={{flex: 1, backgroundColor: 'transparent'}}
        data={ready ? rows : rows.slice(0, 4)}
        renderItem={({item}) => <>{item}</>}
        keyExtractor={(item, index) =>
          React.isValidElement(item) && item.key !== null ? String(item.key) : String(index)
        }
        initialNumToRender={4}
        maxToRenderPerBatch={1}
        updateCellsBatchingPeriod={50}
        windowSize={3}
        removeClippedSubviews={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{paddingHorizontal: 20, paddingBottom: 40 + floatingTabBarInset, paddingTop: 20}}
      />
    </View>
  );
};
export default SettingsPage;
