import { boxAndPiece, type Presentation } from '@/shared/presentations';

export type CatalogProduct = {
  id: string; category: string; name: string; pack: string; presentations: Presentation[];
  suggested: string; image: string;
  badge?: string; badgeKind?: 'sale' | 'stock' | 'flash'; availability: string;
  quantity?: number; featured?: boolean;
};

export const categories = ['Todas', 'Refrescos', 'Cervezas', 'Aceites y Granos', 'Botanas', 'Limpieza'];

export const products: CatalogProduct[] = [
  { id: 'coca', category: 'Refrescos', name: 'Coca-Cola 600 ml', pack: 'Caja × 24 botellas', presentations: boxAndPiece('Caja', 24, 41280, 1800), suggested: 'Sug. $21.00', availability: 'Surtido inmediato', quantity: 2, featured: true, image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuATJC9w8uWN3zdZgUterQRpAMr2MUhykv83wWOw35RaQbpDP5SmmFvqg_gQc4f-iHyAF54QJnHLJEpF-9xorQuhWHSaHwD5DL_gsJkqRINA-m5OSHhVQ9XR0dvqpt42inuSlGNO5K9WLuv2vv5CohZSeTIH4_6OfORz2T1DyGFLvqQXY-0QL4QznPoyVZuYRnLIRsIgNUELqFZo-XkbTTjj7xZdGCAccBIi52c_yYhuJp0CmejjaMVlMg' },
  { id: 'sabritas', category: 'Botanas', name: 'Sabritas Clásicas Sal 45g', pack: 'Caja × 30 bolsas', presentations: boxAndPiece('Caja', 30, 48000, 1700), suggested: 'Sug. $20.00', badge: 'En Stock', badgeKind: 'stock', availability: 'Alta rotación', image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuB8F7QBGlmhmwp87ALgro0Ru77hmozxpR83gegZ_xu7H9RxkwoxWDg5Bsl4zZkNDB29ZcJdakl3ypzOE8aZtpB7d0kLPxP_todV894ZEs_-CKP3R_sS1BxxKNRN9AeOyKW3qrfFMLMkbm8qClZwGPPq00_vNlaqHYKL9ktA1MgCtqSfhuBGcvy3Ke-hXEk0cmVDsUjgVSdZlJu-Hr5ib93goDQ91JhQFnHlB_LWdYUdx9NheoPfNsW_Sw' },
  { id: 'nutrioli', category: 'Aceites y Granos', name: 'Aceite Nutrioli 946ml', pack: 'Caja × 12 piezas', presentations: boxAndPiece('Caja', 12, 43200, 3800), suggested: 'Sug. $43.00', availability: 'Surtido inmediato', image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAFbNGMlXA87c8WwbPgadelkzq3tXbZ1j-yChy6_VIlBWYJJWm5EFqAhehq9n-lEDbwhM-oVG3U4bJqpdnlfy0x5zBRc6oQCUQclW4ZluUm4S2tR5tDWEp0zXcTkz72r2HmJpGQUCsihPOj_MRIUshP1HM5FH5lhR0Ep73NLLysp6XErhz75Za_YQMmYggUBGgAv6Fq9zsQkz3HZLhwr68QMmz383Q_B_P9b3I4l3pbLID3tYn2OMwPtg' },
  { id: 'gamesa', category: 'Abarrotes', name: 'Galletas Gamesa Marías', pack: 'Bulto × 20 rollos', presentations: boxAndPiece('Bulto', 20, 31000, 1650), suggested: 'Sug. $20.00', availability: 'Surtido inmediato', image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDcxwUWgU321BPO4ia0F9YMnPnbwF-RyLgZLJPRavWPigLwIqx3KZr57aK1fJTueKMrR7yklpHUpPXpLQEfdXMWhp4z_vDFJ3HTDFOZLl4Gt_VTKgW9t6vwTaGDpQ0zgsX41nYaYlK2g02pXp1YLYg2dTTdBkPGrYeKf2iTkgB5JMmLezGlYxoT6e1xPR1CzN3MKETQAYpVVXSMTzgCVnffggrXIyXY8KiipJEn1Tz-US-Sdaz7f1ecHw' },
  { id: 'victoria', category: 'Cervezas', name: 'Cerveza Victoria Mega 1.2L', pack: 'Cartón × 24 botellas', presentations: boxAndPiece('Cartón', 24, 45600, 2000), suggested: 'Sug. $24.00', availability: 'Surtido inmediato', quantity: 1, featured: true, image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCoEUNXtROBXRYYVPrcQkEj4I7N52B3L7J8VRUlcoj6eqjurV38P4PXp8dc4eyAyQAM62T0lqY_5InKu4DEqwxWJyxIc1B6Du_ot2IFkfO6mE5ZVn5HhiHul-0Uuha2q_vrepwWHpG978EQNuhinv75V-COWLhXLTmuuodrhnuGIOrTtFKhDoNJ1OFUWSEFkxtEoHOTpXC2_BrI9tZBV6ME8UZMFjs3hCgxCkCQRWrNFMFJZgE62yj3Tg' },
  { id: 'maseca', category: 'Granos y Harinas', name: 'Harina Maseca 1kg', pack: 'Bulto × 10 kg', presentations: boxAndPiece('Bulto', 10, 19500, 2050), suggested: 'Sug. $24.50', availability: 'Surtido inmediato', image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuD--B8Z5vITIn9WoduexmI_4Khb8AuMuPQohQbpKZ6SDMKJ9VsjFN5n2JAyn3LuTFVx3d4VFnuj9wYGbfrmMblx8XqLTsbLU3fR_yjjsOTjF8g2rJi84F1p2-5BWjs8r88D8rcsh8HVDlMHkeY0SuryAdVmwZ5XC8FwdFXfjlLT38BZhSS3CSw7xm94776agzWg2eCZtdhf74OrI40xIdKv0nILlWe4dTA0K8UJyWkCZTMd9YOQlYIdKg' },
];
