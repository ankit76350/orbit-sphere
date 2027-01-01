package com.orbitastra.backend.models.common.enums;

import java.util.Locale;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * Every ISO 4217 currency code, as a closed set. Built the same way as {@link CountryCode}.
 *
 * <p><b>The constant name IS the code</b>: "INR" is a legal Java name, so {@code name()} is already
 * what the request, the response and the database hold. No converter is needed.
 *
 * <p><b>{@link #fromCode} exists for the message.</b> Without it, a wrong value would be answered
 * with a list of every accepted code, more than two hundred of them. One sentence naming the bad
 * value is more use.
 *
 * <p><b>Generated from {@code java.util.Currency.getAvailableCurrencies()}</b>, so the list is the
 * JDK's and the names in the comments are its English names. Nothing was typed by hand. A few old
 * codes the JDK still knows are included; they do no harm.
 *
 * <p>Used by every amount of money in the school's own finance: fee heads, fee structures, bills,
 * payments and the rest of {@code models/finance}. A school in India uses {@link #INR}.
 */
public enum CurrencyCode {

    /** Andorran Peseta. */
    ADP,
    /** United Arab Emirates Dirham. */
    AED,
    /** Afghan Afghani (1927–2002). */
    AFA,
    /** Afghan Afghani. */
    AFN,
    /** Albanian Lek. */
    ALL,
    /** Armenian Dram. */
    AMD,
    /** Netherlands Antillean Guilder. */
    ANG,
    /** Angolan Kwanza. */
    AOA,
    /** Argentine Peso. */
    ARS,
    /** Austrian Schilling. */
    ATS,
    /** Australian Dollar. */
    AUD,
    /** Aruban Florin. */
    AWG,
    /** AYM. */
    AYM,
    /** Azerbaijani Manat (1993–2006). */
    AZM,
    /** Azerbaijani Manat. */
    AZN,
    /** Bosnia-Herzegovina Convertible Mark. */
    BAM,
    /** Barbadian Dollar. */
    BBD,
    /** Bangladeshi Taka. */
    BDT,
    /** Belgian Franc. */
    BEF,
    /** Bulgarian Hard Lev. */
    BGL,
    /** Bulgarian Lev. */
    BGN,
    /** Bahraini Dinar. */
    BHD,
    /** Burundian Franc. */
    BIF,
    /** Bermudan Dollar. */
    BMD,
    /** Brunei Dollar. */
    BND,
    /** Bolivian Boliviano. */
    BOB,
    /** Bolivian Mvdol. */
    BOV,
    /** Brazilian Real. */
    BRL,
    /** Bahamian Dollar. */
    BSD,
    /** Bhutanese Ngultrum. */
    BTN,
    /** Botswanan Pula. */
    BWP,
    /** Belarusian Ruble (1994–1999). */
    BYB,
    /** Belarusian Ruble. */
    BYN,
    /** Belarusian Ruble (2000–2016). */
    BYR,
    /** Belize Dollar. */
    BZD,
    /** Canadian Dollar. */
    CAD,
    /** Congolese Franc. */
    CDF,
    /** WIR Euro. */
    CHE,
    /** Swiss Franc. */
    CHF,
    /** WIR Franc. */
    CHW,
    /** Chilean Unit of Account (UF). */
    CLF,
    /** Chilean Peso. */
    CLP,
    /** Chinese Yuan. */
    CNY,
    /** Colombian Peso. */
    COP,
    /** Colombian Real Value Unit. */
    COU,
    /** Costa Rican Colón. */
    CRC,
    /** Serbian Dinar (2002–2006). */
    CSD,
    /** Cuban Convertible Peso. */
    CUC,
    /** Cuban Peso. */
    CUP,
    /** Cape Verdean Escudo. */
    CVE,
    /** Cypriot Pound. */
    CYP,
    /** Czech Koruna. */
    CZK,
    /** German Mark. */
    DEM,
    /** Djiboutian Franc. */
    DJF,
    /** Danish Krone. */
    DKK,
    /** Dominican Peso. */
    DOP,
    /** Algerian Dinar. */
    DZD,
    /** Estonian Kroon. */
    EEK,
    /** Egyptian Pound. */
    EGP,
    /** Eritrean Nakfa. */
    ERN,
    /** Spanish Peseta. */
    ESP,
    /** Ethiopian Birr. */
    ETB,
    /** Euro. */
    EUR,
    /** Finnish Markka. */
    FIM,
    /** Fijian Dollar. */
    FJD,
    /** Falkland Islands Pound. */
    FKP,
    /** French Franc. */
    FRF,
    /** British Pound. */
    GBP,
    /** Georgian Lari. */
    GEL,
    /** Ghanaian Cedi (1979–2007). */
    GHC,
    /** Ghanaian Cedi. */
    GHS,
    /** Gibraltar Pound. */
    GIP,
    /** Gambian Dalasi. */
    GMD,
    /** Guinean Franc. */
    GNF,
    /** Greek Drachma. */
    GRD,
    /** Guatemalan Quetzal. */
    GTQ,
    /** Guinea-Bissau Peso. */
    GWP,
    /** Guyanaese Dollar. */
    GYD,
    /** Hong Kong Dollar. */
    HKD,
    /** Honduran Lempira. */
    HNL,
    /** Croatian Kuna. */
    HRK,
    /** Haitian Gourde. */
    HTG,
    /** Hungarian Forint. */
    HUF,
    /** Indonesian Rupiah. */
    IDR,
    /** Irish Pound. */
    IEP,
    /** Israeli New Shekel. */
    ILS,
    /** Indian Rupee. */
    INR,
    /** Iraqi Dinar. */
    IQD,
    /** Iranian Rial. */
    IRR,
    /** Icelandic Króna. */
    ISK,
    /** Italian Lira. */
    ITL,
    /** Jamaican Dollar. */
    JMD,
    /** Jordanian Dinar. */
    JOD,
    /** Japanese Yen. */
    JPY,
    /** Kenyan Shilling. */
    KES,
    /** Kyrgystani Som. */
    KGS,
    /** Cambodian Riel. */
    KHR,
    /** Comorian Franc. */
    KMF,
    /** North Korean Won. */
    KPW,
    /** South Korean Won. */
    KRW,
    /** Kuwaiti Dinar. */
    KWD,
    /** Cayman Islands Dollar. */
    KYD,
    /** Kazakhstani Tenge. */
    KZT,
    /** Laotian Kip. */
    LAK,
    /** Lebanese Pound. */
    LBP,
    /** Sri Lankan Rupee. */
    LKR,
    /** Liberian Dollar. */
    LRD,
    /** Lesotho Loti. */
    LSL,
    /** Lithuanian Litas. */
    LTL,
    /** Luxembourgian Franc. */
    LUF,
    /** Latvian Lats. */
    LVL,
    /** Libyan Dinar. */
    LYD,
    /** Moroccan Dirham. */
    MAD,
    /** Moldovan Leu. */
    MDL,
    /** Malagasy Ariary. */
    MGA,
    /** Malagasy Franc. */
    MGF,
    /** Macedonian Denar. */
    MKD,
    /** Myanmar Kyat. */
    MMK,
    /** Mongolian Tugrik. */
    MNT,
    /** Macanese Pataca. */
    MOP,
    /** Mauritanian Ouguiya (1973–2017). */
    MRO,
    /** Mauritanian Ouguiya. */
    MRU,
    /** Maltese Lira. */
    MTL,
    /** Mauritian Rupee. */
    MUR,
    /** Maldivian Rufiyaa. */
    MVR,
    /** Malawian Kwacha. */
    MWK,
    /** Mexican Peso. */
    MXN,
    /** Mexican Investment Unit. */
    MXV,
    /** Malaysian Ringgit. */
    MYR,
    /** Mozambican Metical (1980–2006). */
    MZM,
    /** Mozambican Metical. */
    MZN,
    /** Namibian Dollar. */
    NAD,
    /** Nigerian Naira. */
    NGN,
    /** Nicaraguan Córdoba. */
    NIO,
    /** Dutch Guilder. */
    NLG,
    /** Norwegian Krone. */
    NOK,
    /** Nepalese Rupee. */
    NPR,
    /** New Zealand Dollar. */
    NZD,
    /** Omani Rial. */
    OMR,
    /** Panamanian Balboa. */
    PAB,
    /** Peruvian Sol. */
    PEN,
    /** Papua New Guinean Kina. */
    PGK,
    /** Philippine Piso. */
    PHP,
    /** Pakistani Rupee. */
    PKR,
    /** Polish Zloty. */
    PLN,
    /** Portuguese Escudo. */
    PTE,
    /** Paraguayan Guarani. */
    PYG,
    /** Qatari Rial. */
    QAR,
    /** Romanian Leu (1952–2006). */
    ROL,
    /** Romanian Leu. */
    RON,
    /** Serbian Dinar. */
    RSD,
    /** Russian Ruble. */
    RUB,
    /** Russian Ruble (1991–1998). */
    RUR,
    /** Rwandan Franc. */
    RWF,
    /** Saudi Riyal. */
    SAR,
    /** Solomon Islands Dollar. */
    SBD,
    /** Seychellois Rupee. */
    SCR,
    /** Sudanese Dinar (1992–2007). */
    SDD,
    /** Sudanese Pound. */
    SDG,
    /** Swedish Krona. */
    SEK,
    /** Singapore Dollar. */
    SGD,
    /** St. Helena Pound. */
    SHP,
    /** Slovenian Tolar. */
    SIT,
    /** Slovak Koruna. */
    SKK,
    /** Sierra Leonean Leone. */
    SLE,
    /** Sierra Leonean Leone. */
    SLL,
    /** Somali Shilling. */
    SOS,
    /** Surinamese Dollar. */
    SRD,
    /** Surinamese Guilder. */
    SRG,
    /** South Sudanese Pound. */
    SSP,
    /** São Tomé & Príncipe Dobra (1977–2017). */
    STD,
    /** São Tomé & Príncipe Dobra. */
    STN,
    /** Salvadoran Colón. */
    SVC,
    /** Syrian Pound. */
    SYP,
    /** Swazi Lilangeni. */
    SZL,
    /** Thai Baht. */
    THB,
    /** Tajikistani Somoni. */
    TJS,
    /** Turkmenistani Manat (1993–2009). */
    TMM,
    /** Turkmenistani Manat. */
    TMT,
    /** Tunisian Dinar. */
    TND,
    /** Tongan Paʻanga. */
    TOP,
    /** Timorese Escudo. */
    TPE,
    /** Turkish Lira (1922–2005). */
    TRL,
    /** Turkish Lira. */
    TRY,
    /** Trinidad & Tobago Dollar. */
    TTD,
    /** New Taiwan Dollar. */
    TWD,
    /** Tanzanian Shilling. */
    TZS,
    /** Ukrainian Hryvnia. */
    UAH,
    /** Ugandan Shilling. */
    UGX,
    /** US Dollar. */
    USD,
    /** US Dollar (Next day). */
    USN,
    /** US Dollar (Same day). */
    USS,
    /** Uruguayan Peso (Indexed Units). */
    UYI,
    /** Uruguayan Peso. */
    UYU,
    /** Uzbekistani Som. */
    UZS,
    /** Venezuelan Bolívar (1871–2008). */
    VEB,
    /** Venezuelan Bolívar Soberano. */
    VED,
    /** Venezuelan Bolívar (2008–2018). */
    VEF,
    /** Venezuelan Bolívar. */
    VES,
    /** Vietnamese Dong. */
    VND,
    /** Vanuatu Vatu. */
    VUV,
    /** Samoan Tala. */
    WST,
    /** Central African CFA Franc. */
    XAF,
    /** Silver. */
    XAG,
    /** Gold. */
    XAU,
    /** European Composite Unit. */
    XBA,
    /** European Monetary Unit. */
    XBB,
    /** European Unit of Account (XBC). */
    XBC,
    /** European Unit of Account (XBD). */
    XBD,
    /** East Caribbean Dollar. */
    XCD,
    /** Caribbean Guilder. */
    XCG,
    /** Special Drawing Rights. */
    XDR,
    /** French Gold Franc. */
    XFO,
    /** French UIC-Franc. */
    XFU,
    /** West African CFA Franc. */
    XOF,
    /** Palladium. */
    XPD,
    /** CFP Franc. */
    XPF,
    /** Platinum. */
    XPT,
    /** Sucre. */
    XSU,
    /** Testing Currency Code. */
    XTS,
    /** ADB Unit of Account. */
    XUA,
    /** Unknown Currency. */
    XXX,
    /** Yemeni Rial. */
    YER,
    /** Yugoslavian New Dinar (1994–2002). */
    YUM,
    /** South African Rand. */
    ZAR,
    /** Zambian Kwacha (1968–2012). */
    ZMK,
    /** Zambian Kwacha. */
    ZMW,
    /** Zimbabwean Dollar (1980–2008). */
    ZWD,
    /** Zimbabwe Gold. */
    ZWG,
    /** Zimbabwean Dollar (2009). */
    ZWL,
    /** ZWN. */
    ZWN,
    /** Zimbabwean Dollar (2008). */
    ZWR;

    /** How many codes this enum covers. */
    public static final int TOTAL = 232;

    /**
     * The currency with this code.
     *
     * <p>Spaces around it are ignored and small letters are fine, so "inr" means "INR".
     *
     * @throws IllegalArgumentException naming the wrong value, which the request handler turns into
     *                                  a 400 naming the field
     */
    @JsonCreator
    public static CurrencyCode fromCode(String code) {
        String candidate = code == null ? "" : code.trim().toUpperCase(Locale.ENGLISH);
        try {
            return valueOf(candidate);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException(
                    "'" + code + "' is not an ISO 4217 currency code. Use a three-letter code "
                            + "such as INR.");
        }
    }

    /** The code, which is the constant's own name. Here so callers need not say {@code name()}. */
    public String getCode() {
        return name();
    }
}
