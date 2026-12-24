import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import { actions, useApp } from '@/data/store';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { CategoryIcon } from '@/ui/finance';
import { Screen, toast } from '@/ui/layout';
import { AppText, Button, Card, Chip, Icon, IconButton } from '@/ui/primitives';

export default function CategoriesScreen() {
  const c = useColors();
  const { t, categoryName } = useT();
  const categories = useApp((s) => s.categories);
  const rules = useApp((s) => s.rules);
  const [contains, setContains] = useState('');
  const [categoryId, setCategoryId] = useState('dining');

  const visible = categories.filter((x) => x.id !== 'internal');
  const saveRule = () => {
    if (!contains.trim()) return toast(t('ifContains'));
    actions.learnCategory(contains.trim(), categoryId); // also re-files past matching transactions
    toast(t('ruleCreated', { text: contains.trim(), category: categoryName(categories.find((x) => x.id === categoryId)) }));
    setContains('');
  };

  return (
    <Screen>
      <AppText variant="caption" muted style={{ marginTop: space.sm, marginBottom: space.sm }}>
        {t('categories')}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {visible.map((cat) => (
          <View
            key={cat.id}
            style={{ flexBasis: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.md, backgroundColor: c.surfaceBright, borderWidth: 1, borderColor: c.outlineVariant }}>
            <CategoryIcon category={cat} size={32} />
            <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
              {categoryName(cat)}
            </AppText>
          </View>
        ))}
      </View>

      <AppText variant="caption" muted style={{ marginTop: space.lg, marginBottom: space.sm }}>
        {t('autoRules')}
      </AppText>
      <View style={{ gap: space.sm }}>
        {rules.map((r) => (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surfaceBright, borderWidth: 1, borderColor: c.outlineVariant, borderRadius: radius.md, paddingLeft: space.md }}>
            <View style={{ flex: 1, paddingVertical: space.sm }}>
              <AppText variant="mono">counterparty contains “{r.contains}”</AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon name="arrow-right" size={14} color={c.primary} />
                <AppText variant="caption" color={c.primary}>
                  {categoryName(categories.find((x) => x.id === r.categoryId))}
                </AppText>
              </View>
            </View>
            <IconButton icon="trash-can-outline" label={t('delete')} color={c.textMuted} onPress={() => actions.deleteRule(r.id)} />
          </View>
        ))}
      </View>

      <Card tone="container" style={{ marginTop: space.lg, gap: space.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="subtitle">{t('addRule')}</AppText>
          <Icon name="auto-fix" color={c.primary} />
        </View>
        <View style={{ gap: 4 }}>
          <AppText variant="caption" muted>
            {t('ifContains')}
          </AppText>
          <TextInput
            value={contains}
            onChangeText={setContains}
            placeholder="Kuriftu"
            placeholderTextColor={c.textMuted}
            accessibilityLabel={t('ifContains')}
            style={{ backgroundColor: c.surfaceBright, borderRadius: radius.md, padding: space.md, color: c.text, fontSize: 15, borderWidth: 1, borderColor: c.outlineVariant }}
          />
        </View>
        <View style={{ gap: 4 }}>
          <AppText variant="caption" muted>
            {t('assignCategory')}
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
            {visible
              .filter((x) => x.kind === 'expense')
              .map((cat) => (
                <Chip key={cat.id} label={categoryName(cat)} selected={categoryId === cat.id} onPress={() => setCategoryId(cat.id)} />
              ))}
          </ScrollView>
        </View>
        <Button label={t('saveRule')} onPress={saveRule} />
      </Card>
    </Screen>
  );
}
