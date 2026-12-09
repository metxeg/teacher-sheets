import { AllergenType } from '../types';

export const ALL_ALLERGENS: { name: AllergenType; code: string }[] = [
  { name: 'Gluten', code: 'GLU' },
  { name: 'Crustáceos', code: 'CRU' },
  { name: 'Huevos', code: 'HUE' },
  { name: 'Pescado', code: 'PES' },
  { name: 'Cacahuetes', code: 'CAC' },
  { name: 'Soja', code: 'SOJ' },
  { name: 'Lácteos', code: 'LAC' },
  { name: 'Frutos de cáscara', code: 'FRU' },
  { name: 'Apio', code: 'API' },
  { name: 'Mostaza', code: 'MOS' },
  { name: 'Sésamo', code: 'SES' },
  { name: 'Dióxido de azufre y sulfitos', code: 'SUL' },
  { name: 'Altramuces', code: 'ALT' },
  { name: 'Moluscos', code: 'MOL' },
];

export function formatAllergenName(name: string): string {
  if (!name) return '';
  if (name.toUpperCase() === 'LÁCTEOS' || name.toUpperCase() === 'LACTEOS') {
    return 'Lácteos';
  }
  const found = ALL_ALLERGENS.find((a) => a.name.toLowerCase() === name.toLowerCase());
  if (found) return found.name;
  return name;
}
