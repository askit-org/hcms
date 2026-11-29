import type { ClinicSettings } from '@/lib/providers/types';

export interface ServiceRateOption {
  key?: string;
  name: string;
  price: number;
  category?: string;
  isCustom?: boolean;
}

/**
 * Returns the unified list of all available clinic procedures and services,
 * strictly synchronized with the doctor's configured rates in Settings.
 */
export function getAvailableClinicServices(settings?: ClinicSettings | null): ServiceRateOption[] {
  const rates = (settings as any)?.serviceRates || {};

  // Standard clinical services mapped to human-readable names with doctor's configured rates
  const standardServices: ServiceRateOption[] = [
    {
      key: 'saline',
      name: 'Saline / IV Fluid (500ml)',
      price: rates.saline !== undefined ? Number(rates.saline) : 350,
    },
    {
      key: 'cannulation',
      name: 'IV Cannulation & Infusion Set',
      price: rates.cannulation !== undefined ? Number(rates.cannulation) : 250,
    },
    {
      key: 'ivInjection',
      name: 'IV Injection',
      price: rates.ivInjection !== undefined ? Number(rates.ivInjection) : 150,
    },
    {
      key: 'imInjection',
      name: 'IM Injection',
      price: rates.imInjection !== undefined ? Number(rates.imInjection) : 100,
    },
    {
      key: 'dressing',
      name: 'Wound Dressing & Bandaging',
      price: rates.dressing !== undefined ? Number(rates.dressing) : 200,
    },
    {
      key: 'nebulization',
      name: 'Nebulization Session',
      price: rates.nebulization !== undefined ? Number(rates.nebulization) : 150,
    },
    {
      key: 'ecg',
      name: 'ECG (12-Lead)',
      price: rates.ecg !== undefined ? Number(rates.ecg) : 300,
    },
    {
      key: 'suture',
      name: 'Suture / Stitching',
      price: rates.suture !== undefined ? Number(rates.suture) : 500,
    },
    {
      key: 'grbs',
      name: 'Blood Sugar Monitoring (GRBS)',
      price: rates.grbs !== undefined ? Number(rates.grbs) : 80,
    },
    {
      key: 'nursingCare',
      name: 'Daily Nursing & Vitals Care',
      price: rates.nursingCare !== undefined ? Number(rates.nursingCare) : 300,
    },
  ];

  // Map to prevent duplicates
  const serviceMap = new Map<string, ServiceRateOption>();
  for (const s of standardServices) {
    serviceMap.set(s.name.toLowerCase(), s);
  }

  // Doctor's custom configured procedures from settings.customServices
  const customList = (settings as any)?.customServices || [];
  if (Array.isArray(customList)) {
    for (const cs of customList) {
      if (cs && cs.name) {
        const cleanName = String(cs.name).trim();
        const price = Number(cs.defaultPrice ?? cs.price) || 0;
        serviceMap.set(cleanName.toLowerCase(), {
          name: cleanName,
          price,
          category: cs.category || 'Custom Procedure',
          isCustom: true,
        });
      }
    }
  }

  return Array.from(serviceMap.values());
}
