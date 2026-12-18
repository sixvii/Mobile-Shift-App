import { useMemo, useState } from 'react';
import { Alert, Image, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { BriefcaseBusiness, FileBadge2, FileText, FolderOpen, LockKeyhole, Plus, Search, ShieldCheck, Trash2, WalletCards, X } from 'lucide-react-native';
import { ItemSheet } from '@/components/ItemSheet';
import { Card, IconButton, Label, MotionCard, Page, Pill, ScreenTitle, SectionTitle, usePalette } from '@/components/ui';
import { formatDateKey } from '@/lib/date';
import { RecordItem, useAppStore } from '@/lib/store';

const categories = ['All', 'Employment', 'Payslips', 'Certificates', 'Personal'];

function RecordIcon({ category, color }: { category: string; color: string }) {
  const normalized = category.toLowerCase();
  if (normalized.includes('pay')) return <WalletCards size={17} color={color} />;
  if (normalized.includes('cert')) return <FileBadge2 size={17} color={color} />;
  if (normalized.includes('employ')) return <BriefcaseBusiness size={17} color={color} />;
  return <FileText size={17} color={color} />;
}

function RecordRow({ item, onOpen, onDelete }: { item: RecordItem; onOpen: () => void; onDelete: () => void }) {
  const c = usePalette();
  return (
    <View style={styles.recordRow}>
      <Pressable accessibilityRole="button" onPress={onOpen} style={({ pressed }) => [styles.recordOpen, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={[styles.recordIcon, { backgroundColor: c.elevated }]}><RecordIcon category={item.category} color={c.accent} /></View>
      <View style={{ flex: 1 }}>
        <Label size={12} weight="bold">{item.title}</Label>
        <Label size={10} color={c.secondary} style={{ marginTop: 4 }}>{item.category} · {item.updated}</Label>
      </View>
      <FolderOpen size={16} color={c.muted} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.title}`} onPress={onDelete} style={[styles.deleteRecordButton, { backgroundColor: c.elevated }]}>
        <Trash2 size={14} color={c.muted} />
      </Pressable>
    </View>
  );
}

export default function RecordsScreen() {
  const c = usePalette();
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<RecordItem | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const records = useAppStore((state) => state.records);
  const addRecord = useAppStore((state) => state.addRecord);
  const deleteRecord = useAppStore((state) => state.deleteRecord);
  const visibleRecords = useMemo(() => records.filter((record) => {
    const matchesCategory = category === 'All' || record.category.toLowerCase() === category.toLowerCase();
    const matchesQuery = `${record.title} ${record.category}`.toLowerCase().includes(query.toLowerCase());
    return matchesCategory && matchesQuery;
  }), [category, query, records]);

  const pickDocument = async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Use the mobile app', 'File attachments are currently stored in the iOS or Android app.');
      return;
    }
    setIsPicking(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false, base64: false });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) throw new Error('The selected file could not be read.');

      const documentDirectory = FileSystem.documentDirectory;
      if (!documentDirectory) throw new Error('The app document folder is unavailable.');
      const directory = `${documentDirectory}records/`;
      if (!(await FileSystem.getInfoAsync(directory)).exists) {
        await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
      }
      const safeName = asset.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const uri = `${directory}${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
      await FileSystem.copyAsync({ from: asset.uri, to: uri });

      const title = asset.name.replace(/\.[^.]+$/, '') || asset.name;
      addRecord({
        title,
        category: category === 'All' ? 'Personal' : category,
        uri,
        mimeType: asset.mimeType,
        size: asset.size,
      });
    } catch (error) {
      Alert.alert('Could not add document', error instanceof Error ? error.message : String(error));
    } finally {
      setIsPicking(false);
    }
  };

  const removeRecord = (record: RecordItem) => {
    Alert.alert('Delete record?', `Remove ${record.title} and its local file?`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              if (record.uri && Platform.OS !== 'web') await FileSystem.deleteAsync(record.uri, { idempotent: true });
              deleteRecord(record.id);
              if (selectedRecord?.id === record.id) setSelectedRecord(null);
            } catch (error) {
              Alert.alert('Could not delete record', error instanceof Error ? error.message : String(error));
            }
          })();
        },
      },
    ]);
  };

  const shareRecord = async (record: RecordItem) => {
    if (!record.uri) {
      Alert.alert('No file attached', 'This sample record does not have a document attached.');
      return;
    }
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
      await Sharing.shareAsync(record.uri, {
        mimeType: record.mimeType,
        dialogTitle: `Share ${record.title}`,
        UTI: record.mimeType === 'application/pdf' ? 'com.adobe.pdf' : undefined,
      });
    } catch (error) {
      Alert.alert('Could not share document', error instanceof Error ? error.message : String(error));
    }
  };

  const openDocument = async (record: RecordItem) => {
    if (!record.uri) {
      Alert.alert(record.title, `${record.category}\n${record.updated}\n\nThis sample record has no document attached yet.`);
      return;
    }
    try {
      await Linking.openURL(record.uri);
    } catch (error) {
      Alert.alert('Could not open document', error instanceof Error ? error.message : String(error));
    }
  };

  const exportReport = async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Export on mobile', 'The records report can be exported from the iOS or Android app.');
      return;
    }
    try {
      const directory = FileSystem.documentDirectory;
      if (!directory) throw new Error('The app document folder is unavailable.');
      const escapeCsv = (value: string) => `"${value.replace(/"/g, '""')}"`;
      const lines = [
        ['Title', 'Category', 'Last updated', 'File type', 'Size (bytes)'].map(escapeCsv).join(','),
        ...records.map((record) => [
          record.title,
          record.category,
          record.updated,
          record.mimeType ?? '',
          record.size === undefined ? '' : `${record.size}`,
        ].map(escapeCsv).join(',')),
      ];
      const uri = `${directory}shiftly-records-${formatDateKey(new Date())}.csv`;
      await FileSystem.writeAsStringAsync(uri, lines.join('\n'));
      if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
      await Sharing.shareAsync(uri, { mimeType: 'text/csv', dialogTitle: 'Export Shiftly records' });
    } catch (error) {
      Alert.alert('Could not export report', error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <Page>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenTitle eyebrow="Keep the important close" title="Records" action={<IconButton icon={Plus} label="Add a record" onPress={() => setSheetOpen(true)} />} />

        <MotionCard>
          <View style={[styles.banner, { backgroundColor: c.elevated, borderColor: c.line }]}>
            <View style={[styles.bannerIcon, { backgroundColor: c.surface }]}><ShieldCheck size={20} color={c.accent} /></View>
            <View style={{ flex: 1 }}>
              <Label size={13} weight="bold">Your work-life folder</Label>
              <Label color={c.secondary} size={10} style={{ marginTop: 4, lineHeight: 16 }}>Files are stored on this device and can be shared or exported.</Label>
            </View>
            <LockKeyhole size={15} color={c.muted} />
          </View>
        </MotionCard>

        <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Search size={16} color={c.muted} />
          <TextInput value={query} onChangeText={setQuery} placeholder="Search your records" placeholderTextColor={c.muted}
            style={[styles.searchInput, { color: c.text }]} accessibilityLabel="Search records" />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
          {categories.map((value) => <Pill key={value} active={category === value} onPress={() => setCategory(value)}>{value}</Pill>)}
        </ScrollView>

        <SectionTitle title="Your records" action="Export report" onAction={() => void exportReport()} />
        {visibleRecords.length ? (
          <Card style={styles.listCard}>
            {visibleRecords.map((item, index) => (
              <View key={item.id}>
                {index > 0 ? <View style={[styles.separator, { backgroundColor: c.line }]} /> : null}
                <RecordRow item={item} onOpen={() => setSelectedRecord(item)} onDelete={() => removeRecord(item)} />
              </View>
            ))}
          </Card>
        ) : (
          <Card style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: c.elevated }]}><Search size={19} color={c.accent} /></View>
            <Label size={13} weight="bold">No matching records</Label>
            <Label color={c.secondary} size={11} style={{ marginTop: 4, textAlign: 'center' }}>Try another search or add your first record.</Label>
          </Card>
        )}

        <SectionTitle title="Good to know" />
        <Card style={styles.privacy}>
          <View style={[styles.privacyIcon, { backgroundColor: c.elevated }]}><LockKeyhole size={16} color={c.blue} /></View>
          <View style={{ flex: 1 }}>
            <Label size={11} weight="bold">Built with privacy in mind</Label>
            <Label color={c.secondary} size={10} style={{ marginTop: 4, lineHeight: 16 }}>Attached files stay in local app storage. Secure cloud backup and account-level privacy will be available when the backend is connected.</Label>
          </View>
        </Card>
        <View style={{ height: 15 }} />
      </ScrollView>
      <Pressable accessibilityRole="button" onPress={() => void pickDocument()} disabled={isPicking} style={({ pressed }) => [styles.fab, { backgroundColor: c.accent, opacity: isPicking ? 0.55 : pressed ? 0.8 : 1 }]}>
        <Plus size={19} color={c.accentInk} strokeWidth={2.2} />
        <Label color={c.accentInk} size={12} weight="bold">{isPicking ? 'Adding…' : 'Add file'}</Label>
      </Pressable>
      <ItemSheet visible={sheetOpen} kind="record" onClose={() => setSheetOpen(false)} />
      <Modal visible={selectedRecord !== null} transparent animationType="slide" onRequestClose={() => setSelectedRecord(null)}>
        <View style={styles.previewBackdrop}>
          <View style={[styles.previewSheet, { backgroundColor: c.surface, borderColor: c.line }]}>
            <View style={styles.previewHeader}>
              <View style={{ flex: 1 }}>
                <Label size={14} weight="bold" numberOfLines={1}>{selectedRecord?.title}</Label>
                <Label size={10} color={c.secondary} style={{ marginTop: 4 }}>{selectedRecord?.category} · {selectedRecord?.updated}</Label>
              </View>
              <IconButton icon={X} label="Close document preview" onPress={() => setSelectedRecord(null)} />
            </View>
            {selectedRecord?.uri && selectedRecord.mimeType?.startsWith('image/') ? (
              <Image source={{ uri: selectedRecord.uri }} resizeMode="contain" style={styles.previewImage} />
            ) : (
              <View style={[styles.filePreview, { backgroundColor: c.elevated }]}>
                <FileText size={28} color={c.accent} />
                <Label size={11} weight="bold" style={{ marginTop: 10 }}>
                  {selectedRecord?.mimeType === 'application/pdf' ? 'PDF document' : selectedRecord?.mimeType ?? 'Document'}
                </Label>
                <Label size={9} color={c.secondary} style={{ marginTop: 4, textAlign: 'center' }}>
                  Open the file in a compatible app to preview it.
                </Label>
              </View>
            )}
            {selectedRecord?.uri ? (
              <View style={styles.previewActions}>
                <Pressable accessibilityRole="button" onPress={() => void openDocument(selectedRecord)} style={[styles.previewButton, { backgroundColor: c.elevated }]}>
                  <FolderOpen size={15} color={c.accent} />
                  <Label size={10} weight="bold">Open file</Label>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => void shareRecord(selectedRecord)} style={[styles.previewButton, { backgroundColor: c.accent }]}>
                  <Label size={10} weight="bold" color={c.accentInk}>Share</Label>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 21, paddingTop: 22, paddingBottom: 105 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 22, padding: 16 },
  bannerIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  searchBox: { minHeight: 48, borderRadius: 15, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, gap: 9, marginTop: 20 },
  searchInput: { flex: 1, fontFamily: 'Manrope_500Medium', fontSize: 12, paddingVertical: 0 },
  categoryRow: { gap: 7, paddingVertical: 15 },
  listCard: { paddingHorizontal: 13, paddingVertical: 3 },
  recordRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 13 },
  recordOpen: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  deleteRecordButton: { width: 31, height: 31, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  recordIcon: { height: 38, width: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 49 },
  empty: { alignItems: 'center', paddingVertical: 25, paddingHorizontal: 20 },
  emptyIcon: { height: 40, width: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 11 },
  privacy: { flexDirection: 'row', gap: 11, alignItems: 'flex-start', padding: 15 },
  privacyIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', right: 22, bottom: 17, minHeight: 48, borderRadius: 17, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 8, elevation: 3 },
  previewBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.54)' },
  previewSheet: { minHeight: 360, maxHeight: '85%', borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, padding: 20, paddingBottom: 28 },
  previewHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 17 },
  previewImage: { width: '100%', height: 260, borderRadius: 16 },
  filePreview: { flex: 1, minHeight: 230, alignItems: 'center', justifyContent: 'center', borderRadius: 18, padding: 20 },
  previewActions: { flexDirection: 'row', gap: 9, marginTop: 16 },
  previewButton: { minHeight: 42, borderRadius: 13, paddingHorizontal: 15, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
});
