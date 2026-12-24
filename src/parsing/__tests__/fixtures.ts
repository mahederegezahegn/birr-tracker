/**
 * SMS fixtures with the result we expect.
 *
 * ⚠️ Every entry marked `synthetic: true` was written by hand to match the publicly known style
 * of each bank's messages. Replace them with REAL samples (names and account numbers masked)
 * as they arrive, and set `synthetic: false`. Real samples are the source of truth.
 */
export type Fixture = {
  name: string;
  address: string;
  body: string;
  synthetic: boolean;
  expect:
    | {
        ok: true;
        kind: string;
        direction: 'debit' | 'credit';
        amount: number; // birr
        fee?: number;
        balanceAfter?: number;
        counterparty?: string;
        reference?: string;
        accountMasked?: string;
      }
    | { ok: false; reason: 'ignore' | 'review' };
};

/**
 * REAL formats (received 2026-11-29). Personal data replaced: names, phone numbers,
 * account digits, transaction IDs and receipt links are fake, but the wording,
 * spacing and punctuation are exactly as the banks send them.
 */
const REAL: Fixture[] = [
  // ---------- telebirr (sender 127) ----------
  {
    name: 'REAL telebirr transfer to person with fee + VAT',
    address: '127',
    synthetic: false,
    body: 'Dear Abebe \nYou have transferred ETB 835.00 to Liya Haile (2519****0001) on 28/11/2026 20:09:22. Your transaction number is DKS0AAAA01. The service fee is  ETB 3.48 and  15% VAT on the service fee is ETB 0.52. Your current E-Money Account  balance is ETB 240.43. To download your payment information please click this link: https://transactioninfo.ethiotelecom.et/receipt/DKS0AAAA01.\n\nThank you for using telebirr\nEthio telecom',
    expect: { ok: true, kind: 'transfer_out', direction: 'debit', amount: 835, fee: 4, balanceAfter: 240.43, counterparty: 'Liya Haile', reference: 'DKS0AAAA01' },
  },
  {
    name: 'REAL telebirr transfer, upper-case name',
    address: '127',
    synthetic: false,
    body: 'Dear Abebe \nYou have transferred ETB 50.00 to DAWIT ALEMU (2519****0002) on 28/11/2026 19:03:38. Your transaction number is DKS0AAAA02. The service fee is  ETB 0.87 and  15% VAT on the service fee is ETB 0.13. Your current E-Money Account  balance is ETB 1,079.43. To download your payment information please click this link: https://transactioninfo.ethiotelecom.et/receipt/DKS0AAAA02.\n\nThank you for using telebirr\nEthio telecom',
    expect: { ok: true, kind: 'transfer_out', direction: 'debit', amount: 50, fee: 1, balanceAfter: 1079.43, counterparty: 'DAWIT ALEMU', reference: 'DKS0AAAA02' },
  },
  {
    name: 'REAL telebirr voice package purchase',
    address: '127',
    synthetic: false,
    body: 'Dear Abebe\nYou have paid ETB 100.00 for package Voice Monthly for 324 Min +162 Min night package bonus purchase made for 911000000 on 28/11/2026 17:08:52. Your transaction number is  DKS0AAAA03. Your current balance is ETB 1,130.43.To download your payment information please click this link: https://transactioninfo.ethiotelecom.et/receipt/DKS0AAAA03\nThank you for using telebirr\nEthio telecom',
    expect: { ok: true, kind: 'airtime', direction: 'debit', amount: 100, balanceAfter: 1130.43, counterparty: 'Ethio telecom · Voice Monthly', reference: 'DKS0AAAA03' },
  },
  {
    name: 'REAL telebirr SMS package purchase',
    address: '127',
    synthetic: false,
    body: 'Dear Abebe\nYou have paid ETB 45.00 for package Monthly SMS Package 960 SMS purchase made for 911000000 on 04/06/2026 09:21:31. Your transaction number is  DF40AAAA04. Your current balance is ETB 176.76.To download your payment information please click this link: https://transactioninfo.ethiotelecom.et/receipt/DF40AAAA04\nThank you for using telebirr\nEthio telecom',
    expect: { ok: true, kind: 'airtime', direction: 'debit', amount: 45, balanceAfter: 176.76, counterparty: 'Ethio telecom · Monthly SMS Package 960 SMS' },
  },
  {
    name: 'REAL telebirr transfer to CBE bank account',
    address: '127',
    synthetic: false,
    body: 'Dear Abebe\nYou have transferred ETB 105.00 successfully from your telebirr account 251911000000 to Commercial Bank of Ethiopia account number 1000000000001 on 28/11/2026 17:08:13. Your telebirr transaction number is DKS0AAAA05 and your bank transaction number is FT26330AAAA5. The service fee is  ETB 2.61 and  15% VAT on the service fee is ETB 0.39. Your current balance is ETB 1,230.43. To download your payment information please click this link: https://transactioninfo.ethiotelecom.et/receipt/DKS0AAAA05\nThank you for using telebirr\nEthio telecom',
    expect: { ok: true, kind: 'transfer_out', direction: 'debit', amount: 105, fee: 3, balanceAfter: 1230.43, counterparty: 'Commercial Bank of Ethiopia', reference: 'DKS0AAAA05' },
  },
  {
    name: 'REAL telebirr received',
    address: '127',
    synthetic: false,
    body: 'Dear Abebe \nYou have received ETB 40.00 from Sara Bekele(2519****0003)  on 03/06/2026 13:02:32. Your transaction number is DF30AAAA06. Your current E-Money Account balance is ETB 365.76.\nThank you for using telebirr\nEthio telecom',
    expect: { ok: true, kind: 'transfer_in', direction: 'credit', amount: 40, balanceAfter: 365.76, counterparty: 'Sara Bekele', reference: 'DF30AAAA06' },
  },
  {
    name: 'REAL telebirr transfer, lower-case name',
    address: '127',
    synthetic: false,
    body: 'Dear Abebe \nYou have transferred ETB 142.00 to tigist worku (2519****0004) on 04/06/2026 09:04:33. Your transaction number is DF40AAAA07. The service fee is  ETB 1.74 and  15% VAT on the service fee is ETB 0.26. Your current E-Money Account  balance is ETB 221.76. To download your payment information please click this link: https://transactioninfo.ethiotelecom.et/receipt/DF40AAAA07.\n\nThank you for using telebirr\nEthio telecom',
    expect: { ok: true, kind: 'transfer_out', direction: 'debit', amount: 142, fee: 2, balanceAfter: 221.76, counterparty: 'tigist worku' },
  },
  // ---------- CBE ----------
  {
    name: 'REAL CBE transfer to account with name in brackets',
    address: 'CBE',
    synthetic: false,
    body: 'Dear Abebe Kebede Alemu You have successfully transferred ETB 1,450.00 from account 1**1111 to account 1**2222 (Yonas Tesfaye Bekele). Service charge of ETB 1.00 and VAT(15%) of ETB 0.15 and Disaster Recovery(5%) of 0.05 with total of ETB 1,451.20. Your current balance is ETB 2,778.64. Thanks for Banking with CBE. https://mbreciept.cbe.com.et/v2-AAAAAAAAAAAAAAAAAAA1  for feedback: https://forms.gle/AAAAAAAAAAAAAAAA',
    expect: { ok: true, kind: 'transfer_out', direction: 'debit', amount: 1450, fee: 1.2, balanceAfter: 2778.64, counterparty: 'Yonas Tesfaye Bekele', accountMasked: '1**1111', reference: 'v2-AAAAAAAAAAAAAAAAAAA1' },
  },
  {
    name: 'REAL CBE transfer where total equals amount',
    address: 'CBE',
    synthetic: false,
    body: 'Dear  Abebe Kebede Alemu You have successfully transferred ETB 700.61 from account 1**1111 to account 1**3333 (Hiwot Mohammed Ali). Service charge of ETB 0.50 and VAT(15%) of ETB0.08 and Disaster Recovery(5%) of 0.03 with total of ETB700.61 .Your current balance is ETB9,889.32. Thanks for Banking with CBE. https://Mbreciept.cbe.com.et/AAAAAAAAAAAAAAAA02',
    expect: { ok: true, kind: 'transfer_out', direction: 'debit', amount: 700.61, balanceAfter: 9889.32, counterparty: 'Hiwot Mohammed Ali', accountMasked: '1**1111' },
  },
  {
    name: 'REAL CBE transfer, total without thousands separator',
    address: 'CBE',
    synthetic: false,
    body: 'Dear  Abebe Kebede Alemu You have successfully transferred ETB 1,501.20 from account 1**1111 to account 1**4444 (Meseret Haile Gebru). Service charge of ETB 1.00 and VAT(15%) of ETB0.15 and Disaster Recovery(5%) of 0.05 with total of ETB1501.20 .Your current balance is ETB5,801.76. Thanks for Banking with CBE. https://Mbreciept.cbe.com.et/v2-AAAAAAAAAAAAAAAA03',
    expect: { ok: true, kind: 'transfer_out', direction: 'debit', amount: 1501.2, balanceAfter: 5801.76, counterparty: 'Meseret Haile Gebru' },
  },
  {
    name: 'REAL CBE received from account',
    address: 'CBE',
    synthetic: false,
    body: 'Dear Abebe Kebede Alemu You have received ETB 220.00 from account 1**5555 (Selam Tadesse Worku) to your account 1**1111. Your current balance is ETB11,389.45. Thanks for Banking with CBE. https://Mbreciept.cbe.com.et/AAAAAAAAAAAAAA04',
    expect: { ok: true, kind: 'transfer_in', direction: 'credit', amount: 220, balanceAfter: 11389.45, counterparty: 'Selam Tadesse Worku', accountMasked: '1**1111' },
  },
  {
    name: 'REAL CBE debit with glued fee amounts',
    address: 'CBE',
    synthetic: false,
    body: 'Dear Mr Abebe your Account 1****1111 has been debited with ETB 602.53 including Service charge ETB2.10ETB0.11 and VAT(15%) ETB0.32. Your Current Balance is ETB 9074.79. Thank you for Banking with CBE!. For feedback https://shorturl.at/AAAAA',
    expect: { ok: true, kind: 'purchase', direction: 'debit', amount: 602.53, fee: 2.53, balanceAfter: 9074.79, accountMasked: '1****1111' },
  },
];

export const FIXTURES: Fixture[] = [
  ...REAL,
  // ---------- CBE ----------
  {
    name: 'CBE debit',
    address: 'CBE',
    synthetic: true,
    body: 'Dear Customer your Account 1*****4821 has been debited with ETB 280.00 . Your Current Balance is ETB 24,650.00. Thank you for Banking with CBE! https://apps.cbe.com.et:100/?id=FT26333ABCDE12',
    expect: { ok: true, kind: 'purchase', direction: 'debit', amount: 280, balanceAfter: 24650, accountMasked: '1*****4821', reference: 'FT26333ABCDE12' },
  },
  {
    name: 'CBE credit from person',
    address: 'CBE',
    synthetic: true,
    body: 'Dear Customer your Account 1*****4821 has been Credited with ETB 1,500.00 from Abebe Kebede, on 25/11/2026 at 09:12:44 with Ref No FT26329XYZ001 Your Current Balance is ETB 26,150.00.',
    expect: { ok: true, kind: 'transfer_in', direction: 'credit', amount: 1500, balanceAfter: 26150, counterparty: 'Abebe Kebede', reference: 'FT26329XYZ001' },
  },
  {
    name: 'CBE transfer out with service charge and VAT',
    address: 'CBE',
    synthetic: true,
    body: 'Dear Customer, You have transfered ETB 2,000.00 to Meron Tadesse on 27/11/2026 at 18:01:10 from your account 1*****4821. Your account has been debited with a S.charge of ETB 0.50 and 15% VAT of ETB0.08, with a total of ETB2,000.58. Your Current Balance is ETB 22,649.42.',
    expect: { ok: true, kind: 'transfer_out', direction: 'debit', amount: 2000, fee: 0.58, balanceAfter: 22649.42, counterparty: 'Meron Tadesse' },
  },
  {
    name: 'CBE salary',
    address: 'CBE',
    synthetic: true,
    body: 'Dear Customer your Account 1*****4821 has been Credited with ETB 32,000.00 Salary for November 2026. Your Current Balance is ETB 54,649.42.',
    expect: { ok: true, kind: 'salary', direction: 'credit', amount: 32000, balanceAfter: 54649.42 },
  },
  // ---------- telebirr ----------
  {
    name: 'telebirr merchant payment',
    address: '127',
    synthetic: true,
    body: 'Dear Customer, You have paid ETB 1,240.00 for goods purchased from 512345 - Shoa Supermarket PLC on 28/11/2026 11:20:14. Your transaction number is CKS8TB9412. Your current E-Money Account balance is ETB 8,410.50.',
    expect: { ok: true, kind: 'purchase', direction: 'debit', amount: 1240, balanceAfter: 8410.5, counterparty: 'Shoa Supermarket', reference: 'CKS8TB9412' },
  },
  {
    name: 'telebirr send money with fee',
    address: '127',
    synthetic: true,
    body: 'Dear Customer You have transferred ETB 500.00 to Hana Girma (2519****5678) on 26/11/2026 14:02:11. Your transaction number is CKQ7ZX1234. The service fee is ETB 0.87 and 15% VAT on the service fee is ETB 0.13. Your current E-Money Account balance is ETB 7,909.50.',
    expect: { ok: true, kind: 'transfer_out', direction: 'debit', amount: 500, fee: 1, balanceAfter: 7909.5, counterparty: 'Hana Girma', reference: 'CKQ7ZX1234' },
  },
  {
    name: 'telebirr received',
    address: '127',
    synthetic: true,
    body: 'Dear Customer You have received ETB 2,000.00 from Commercial Bank of Ethiopia(1000****4821) on 28/11/2026 08:30:51. Your transaction number is CKS8AB0001. Your current E-Money Account balance is ETB 9,650.50.',
    expect: { ok: true, kind: 'transfer_in', direction: 'credit', amount: 2000, balanceAfter: 9650.5, counterparty: 'Commercial Bank of Ethiopia' },
  },
  {
    name: 'telebirr airtime',
    address: '127',
    synthetic: true,
    body: 'You have bought airtime of ETB 100.00 for 2519****1234 on 27/11/2026 09:00:00. Your transaction number is CKR1AIR001. Your current E-Money Account balance is ETB 7,809.50.',
    expect: { ok: true, kind: 'airtime', direction: 'debit', amount: 100, balanceAfter: 7809.5, counterparty: 'Airtime' },
  },
  {
    name: 'telebirr Amharic payment',
    address: '127',
    synthetic: true,
    body: 'ውድ ደንበኛ 350.00 ብር ለ Zemen Cafe ከፍለዋል። ቀሪ ሂሳብዎ 8,060.50 ብር ነው።',
    expect: { ok: true, kind: 'purchase', direction: 'debit', amount: 350, balanceAfter: 8060.5, counterparty: 'Zemen Cafe' },
  },
  // ---------- Other banks ----------
  {
    name: 'Dashen POS',
    address: 'DashenBank',
    synthetic: true,
    body: 'Dashen: Your acct ****1902 debited Birr 850.00 for POS Kuriftu Resort. Fee 0.00.',
    expect: { ok: true, kind: 'purchase', direction: 'debit', amount: 850, counterparty: 'Kuriftu Resort', accountMasked: '****1902' },
  },
  {
    name: 'BOA transfer with service charge',
    address: 'BOA',
    synthetic: true,
    body: 'Abyssinia: Transfer of 1,500 ETB to Abebe K. completed. Service charge 11.50 ETB.',
    expect: { ok: true, kind: 'transfer_out', direction: 'debit', amount: 1500, fee: 11.5, counterparty: 'Abebe K' },
  },
  {
    name: 'Awash ATM',
    address: 'AwashBank',
    synthetic: true,
    body: 'Awash: ATM cash ETB 2,000 at Bole Medhanialem. Bal ETB 12,180.',
    expect: { ok: true, kind: 'withdrawal', direction: 'debit', amount: 2000, balanceAfter: 12180, counterparty: 'Bole Medhanialem' },
  },
  // ---------- Not transactions ----------
  {
    name: 'OTP is ignored',
    address: 'CBE',
    synthetic: true,
    body: 'Your CBE Birr verification code is 482913. Never share it with anyone.',
    expect: { ok: false, reason: 'ignore' },
  },
  {
    name: 'Loan notice goes to review',
    address: 'CBE',
    synthetic: true,
    body: 'Dear Customer, your loan repayment request has been received. Ref FT2611ABC.',
    expect: { ok: false, reason: 'review' },
  },
];
