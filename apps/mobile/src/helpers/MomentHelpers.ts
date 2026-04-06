import moment from "moment-timezone";

export class MomentHelpers {
    static getCountryByTimeZone(userTimeZone: string | undefined = undefined): string {
        userTimeZone = userTimeZone || this.getUserTimeZone();
        const countries = moment.tz.countries();

        for (const country of countries) {
            const timeZones = moment.tz.zonesForCountry(country);

            if (timeZones.includes(userTimeZone)) {
                return new Intl.DisplayNames(['es'], {type: 'region'}).of(country) || '';
            }
        }

        return '';
    }

    static getUserTimeZone(): string {
        return new Intl.DateTimeFormat().resolvedOptions().timeZone;
    }
}
