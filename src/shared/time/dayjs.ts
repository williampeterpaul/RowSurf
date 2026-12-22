// Kept in this file's declarations, so the projects that reference shared see the plugin methods they call.
/// <reference types="dayjs/plugin/relativeTime" preserve="true" />
/// <reference types="dayjs/plugin/utc" preserve="true" />
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import utc from 'dayjs/plugin/utc';

dayjs.extend(relativeTime);
dayjs.extend(utc);

export default dayjs;
