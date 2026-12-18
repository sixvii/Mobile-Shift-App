export type Country = {
  code: string;
  name: string;
  dialCode: string;
  currency: string;
};

export const countries = [
  { code: 'DE', name: 'Germany', dialCode: '+49', currency: 'EUR' },
  { code: 'IT', name: 'Italy', dialCode: '+39', currency: 'EUR' },
  { code: 'SCT', name: 'Scotland', dialCode: '+44', currency: 'GBP' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44', currency: 'GBP' },
  { code: 'CA', name: 'Canada', dialCode: '+1', currency: 'CAD' },
  { code: 'AU', name: 'Australia', dialCode: '+61', currency: 'AUD' },
  { code: 'NG', name: 'Nigeria', dialCode: '+234', currency: 'NGN' },
  { code: 'GH', name: 'Ghana', dialCode: '+233', currency: 'GHS' },
  { code: 'US', name: 'United States', dialCode: '+1', currency: 'USD' },
] as const satisfies readonly Country[];

export type CountryCode = (typeof countries)[number]['code'];

export function getCountry(code: string): (typeof countries)[number] {
  const country = countries.find((item) => item.code === code);
  if (!country) throw new Error(`Unsupported country code: ${code}`);
  return country;
}

export function getDefaultCountry(): (typeof countries)[number] {
  const region = Intl.DateTimeFormat().resolvedOptions().locale.split(/[-_]/).pop()?.toUpperCase();
  return countries.find((country) => country.code === region) ?? countries[0];
}
