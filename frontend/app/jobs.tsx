import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { BriefcaseBusiness, MapPin, Pencil, Plus } from 'lucide-react-native';
import { JobSheet } from '@/components/JobSheet';
import { Card, Label, Page, ScreenTitle, SectionTitle, sharedStyles, usePalette } from '@/components/ui';
import { getCountry } from '@/lib/countries';
import { createCurrencyFormatter } from '@/lib/currency';
import { Job, useAppStore } from '@/lib/store';

function JobCard({ job, onEdit }: { job: Job; onEdit: () => void }) {
  const c = usePalette();
  const countryCode = useAppStore((state) => state.countryCode);
  const currencyCode = getCountry(countryCode).currency;
  const payLabel = job.payType === 'hourly'
    ? `${createCurrencyFormatter(currencyCode).format(job.payRate)} / hour`
    : `${createCurrencyFormatter(currencyCode, 0).format(job.payRate)} / year`;

  return (
    <Card style={styles.jobCard}>
      <View style={[styles.jobIcon, { backgroundColor: c.elevated, borderColor: c.line }]}>
        <BriefcaseBusiness size={18} color={job.color} />
      </View>
      <View style={styles.jobCopy}>
        <Label size={14} weight="bold">{job.title}</Label>
        <Label size={11} color={c.secondary} style={{ marginTop: 3 }}>{job.employer}</Label>
        <View style={[sharedStyles.row, { gap: 5, marginTop: 10 }]}>
          <MapPin size={12} color={c.muted} />
          <Label size={10} color={c.secondary}>{job.location}</Label>
        </View>
      </View>
      <View style={styles.jobMeta}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${job.title}`} onPress={onEdit} style={[styles.editButton, { backgroundColor: c.elevated, borderColor: c.line }]}>
          <Pencil size={14} color={c.secondary} />
        </Pressable>
        <Label size={10} color={c.accent} weight="bold" style={{ textAlign: 'right', marginTop: 13 }}>{payLabel}</Label>
      </View>
    </Card>
  );
}

export default function JobsScreen() {
  const c = usePalette();
  const jobs = useAppStore((state) => state.jobs);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);

  const closeSheet = () => {
    setSheetOpen(false);
    setEditingJob(null);
  };

  return (
    <Page>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenTitle eyebrow="Your work, in one place" title="Jobs & employers" />
        <Card style={styles.summary}>
          <View style={[styles.summaryIcon, { backgroundColor: c.elevated }]}><BriefcaseBusiness size={18} color={c.accent} /></View>
          <View style={{ flex: 1 }}>
            <Label size={12} weight="bold">{jobs.length} {jobs.length === 1 ? 'role' : 'roles'} in your work life</Label>
            <Label size={10} color={c.secondary} style={{ marginTop: 3 }}>Keep each employer and pay rate together.</Label>
          </View>
        </Card>

        <SectionTitle title="Your jobs" />
        {jobs.length ? jobs.map((job) => <JobCard key={job.id} job={job} onEdit={() => { setEditingJob(job); setSheetOpen(true); }} />) : (
          <Card style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: c.elevated }]}><BriefcaseBusiness size={20} color={c.accent} /></View>
            <Label size={13} weight="bold">Start with one job</Label>
            <Label size={11} color={c.secondary} style={{ textAlign: 'center', marginTop: 4, lineHeight: 18 }}>Add a role to make shift planning and estimated pay quicker.</Label>
          </Card>
        )}

        <Card style={[styles.tip, { backgroundColor: c.elevated }]}>
          <Label size={11} weight="bold">Different jobs, different rhythms</Label>
          <Label size={10} color={c.secondary} style={{ marginTop: 4, lineHeight: 17 }}>Choose a saved role when adding a shift to fill in its employer and hourly rate.</Label>
        </Card>
      </ScrollView>

      <Pressable accessibilityRole="button" onPress={() => { setEditingJob(null); setSheetOpen(true); }}
        style={({ pressed }) => [styles.fab, { backgroundColor: c.accent, opacity: pressed ? 0.8 : 1 }]}>
        <Plus size={19} color={c.accentInk} strokeWidth={2.2} />
        <Label color={c.accentInk} size={12} weight="bold">Add job</Label>
      </Pressable>
      {sheetOpen ? <JobSheet job={editingJob} onClose={closeSheet} /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 21, paddingTop: 22, paddingBottom: 105 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 15 },
  summaryIcon: { width: 38, height: 38, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  jobCard: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 14, marginBottom: 10 },
  jobIcon: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  jobCopy: { flex: 1 },
  jobMeta: { alignItems: 'flex-end' },
  editButton: { width: 31, height: 31, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingVertical: 26, paddingHorizontal: 23 },
  emptyIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 11 },
  tip: { padding: 15, marginTop: 10 },
  fab: { position: 'absolute', right: 22, bottom: 17, minHeight: 48, borderRadius: 17, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 8, elevation: 3 },
});
