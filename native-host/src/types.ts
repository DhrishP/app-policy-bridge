export type PolicyFileV1 = {
  version: 1;
  apps?: Record<
    string,
    {
      aliases?: string[];
    }
  >;
  policies: Array<{
    id: string;
    enabled?: boolean;
    when: {
      anyAppRunning?: string[];
      allAppsRunning?: string[];
      noAppsRunning?: string[];
    };
    block: {
      domains: string[];
      exceptions?: string[];
    };
  }>;
};

export type HostResponse = {
  ok: true;
  now: string;
  runningApps: string[];
  blockDomains: string[];
  exceptionDomains: string[];
  matchedPolicyIds: string[];
};


