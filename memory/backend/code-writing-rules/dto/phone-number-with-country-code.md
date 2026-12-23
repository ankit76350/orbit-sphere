# A phone number is always collected with its country code

**Project-wide convention (set 2026-12-22):** every request that takes a phone number takes it in
two fields, and the database stores it as one.

| In the request | Example |
|---|---|
| `phoneCountryCode` | `"+91"` — the dial code, with its `+` |
| `phoneNumber` | `"9876501234"` — digits only, no country code (spaces and a leading 0 are fine) |

**Stored as one value**, the international form: `"+919876501234"`. Unique indexes, sign-in by phone
and existing rows keep working with no migration.

**Responses give the two parts back**, as `phoneCountryCode` and `phoneNumber`.

**One helper does it all:** `common/text/PhoneNumbers`.

- `PhoneNumbers.join(countryCode, number)` → the stored value, or null when no number was sent.
  Refuses `PHONE_COUNTRY_CODE_REQUIRED`, `PHONE_COUNTRY_CODE_INVALID`, `PHONE_NUMBER_INVALID`.
  `+91` numbers must be 10 digits starting 6–9.
- `PhoneNumbers.countryCodeOf(stored)` and `PhoneNumbers.nationalNumberOf(stored)` for responses.

Never write a module's own phone tidying again. Where a field has another name (an emergency
contact's phone, a guardian's alternate phone), its country code field is named after it, such as
`alternatePhoneCountryCode`.

**The one exception:** the sign-in box (identity #4) takes an email or a phone in one box.

**Why:** a 10-digit number alone could be from any country, and guessing India is wrong for the
first school abroad.

**Rolled out:** identity (sign-up, school setup) on 2026-12-22. School, staff, guardian, student,
inquiry and admission follow, module by module.
