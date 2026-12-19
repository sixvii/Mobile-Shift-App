import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { X } from 'lucide-react-native';
import { getCountry } from '@/lib/countries';
import { Job, useAppStore } from '@/lib/store';
import { usePalette } from '@/lib/theme';
import { Label, PrimaryButton } from './ui';

export function JobSheet({ job, onClose }: { job?: Job | null; onClose: () => void }) {
  const c = usePalette();
  const countryCode = useAppStore((state) => state.countryCode);
  const currencyCode = getCountry(countryCode).currency;
  const addJob = useAppStore((state) => state.addJob);
  const updateJob = useAppStore((state) => state.updateJob);
  const deleteJob = useAppStore((state) => state.deleteJob);
  const [title, setTitle] = useState(job?.title ?? '');
  const [employer, setEmployer] = useState(job?.employer ?? '');
  const [location, setLocation] = useState(job?.location ?? '');
  const [payRate, setPayRate] = useState(job ? `${job.payRate}` : '');
  const [payType, setPayType] = useState<Job['payType']>(job?.payType ?? 'hourly');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = () => {
    const rate = Number(payRate);
    if (!title.trim() || !employer.trim()) {
      setError('Add a role and an employer to continue.');
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      setError('Enter a pay rate greater than zero.');
      return;
    }
    const values = {
      title: title.trim(),
      employer: employer.trim(),
      location: location.trim() || 'Not set',
      payType,
      payRate: rate,
      color: job?.color ?? '#1C1C1C',
    };
    if (job) updateJob(job.id, values);
    else addJob(values);
    onClose();
  };

  const remove = () => {
    if (!job) return;
    deleteJob(job.id);
    onClose();
  };

  const inputStyle = [styles.input, { color: c.text, backgroundColor: c.elevated, borderColor: c.line }];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close job form" />
        <View style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.line }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View>
              <Label size={22} weight="extra">{job ? 'Edit job' : 'Add a job'}</Label>
              <Label size={12} color={c.secondary} style={{ marginTop: 3 }}>Keep each role and pay rate in one place.</Label>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={[styles.close, { backgroundColor: c.elevated }]}>
              <X size={18} color={c.text} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.field}>
              <Label color={c.secondary} size={11} weight="bold" style={styles.fieldLabel}>ROLE</Label>
              <TextInput value={title} onChangeText={setTitle} placeholder="e.g. Cafe associate" placeholderTextColor={c.muted} style={inputStyle} />
            </View>
            <View style={styles.field}>
              <Label color={c.secondary} size={11} weight="bold" style={styles.fieldLabel}>EMPLOYER OR CLIENT</Label>
              <TextInput value={employer} onChangeText={setEmployer} placeholder="e.g. Juniper & Co." placeholderTextColor={c.muted} style={inputStyle} />
            </View>
            <View style={styles.field}>
              <Label color={c.secondary} size={11} weight="bold" style={styles.fieldLabel}>PAY TYPE</Label>
              <View style={styles.payTypes}>
                {(['hourly', 'annual'] as const).map((value) => (
                  <Pressable key={value} onPress={() => setPayType(value)} style={[styles.payType, { backgroundColor: payType === value ? c.accent : c.elevated, borderColor: payType === value ? c.accent : c.line }]}>
                    <Label size={11} weight="bold" color={payType === value ? c.accentInk : c.secondary}>{value === 'hourly' ? 'Hourly' : 'Annual salary'}</Label>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={styles.field}>
              <Label color={c.secondary} size={11} weight="bold" style={styles.fieldLabel}>{payType === 'hourly' ? `PAY RATE · ${currencyCode} / HOUR` : `ANNUAL PAY · ${currencyCode}`}</Label>
              <TextInput value={payRate} onChangeText={setPayRate} placeholder="0.00" keyboardType="decimal-pad" placeholderTextColor={c.muted} style={inputStyle} />
            </View>
            <View style={styles.field}>
              <Label color={c.secondary} size={11} weight="bold" style={styles.fieldLabel}>LOCATION</Label>
              <TextInput value={location} onChangeText={setLocation} placeholder="e.g. Downtown or Remote" placeholderTextColor={c.muted} style={inputStyle} />
            </View>
            {error ? <Label color={c.coral} size={12} style={{ marginBottom: 12 }}>{error}</Label> : null}
            <PrimaryButton title={job ? 'Save changes' : 'Save job'} onPress={save} icon={false} style={{ marginBottom: job ? 10 : 12 }} />
            {job ? (
              confirmDelete ? (
                <View style={styles.confirmRow}>
                  <Label size={11} color={c.secondary} style={{ flex: 1 }}>Remove this job?</Label>
                  <Pressable accessibilityRole="button" onPress={() => setConfirmDelete(false)} style={[styles.actionButton, { backgroundColor: c.elevated }]}>
                    <Label size={10} weight="bold">Keep</Label>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={remove} style={[styles.actionButton, { backgroundColor: c.coral }]}>
                    <Label size={10} weight="bold" color={c.accentInk}>Delete</Label>
                  </Pressable>
                </View>
              ) : (
                <Pressable accessibilityRole="button" onPress={() => setConfirmDelete(true)} style={styles.deleteButton}>
                  <Label color={c.coral} size={12} weight="bold">Delete job</Label>
                </Pressable>
              )
            ) : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.54)' },
  sheet: { width: '100%', maxHeight: '90%', borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, paddingHorizontal: 22, paddingBottom: 24 },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center', backgroundColor: '#738078', marginTop: 10, marginBottom: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 21 },
  close: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  field: { marginBottom: 15, width: '100%', minWidth: 0 },
  fieldLabel: { marginBottom: 7 },
  input: { width: '100%', minWidth: 0, borderWidth: 1, minHeight: 48, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Manrope_500Medium', fontSize: 13 },
  payTypes: { flexDirection: 'row', gap: 8 },
  payType: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 13, paddingVertical: 12 },
  deleteButton: { minHeight: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  confirmRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 8 },
  actionButton: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 11 },
});
