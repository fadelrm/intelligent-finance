// Analytics service for PostHog and Sentry integration
// Respects Do Not Track and provides privacy-friendly analytics

interface AnalyticsConfig {
    posthogKey?: string;
    posthogHost?: string;
    sentryDsn?: string;
    environment: string;
}

interface AnalyticsEvent {
    event: string;
    properties?: Record<string, any>;
    distinctId?: string;
}

class AnalyticsService {
    private config: AnalyticsConfig | null = null;
    private isInitialized = false;
    private posthog: any = null;
    private sentry: any = null;

    constructor() {
        this.initialize();
    }

    private initialize() {
        // Check if analytics is disabled via Do Not Track
        if (navigator.doNotTrack === '1' || navigator.doNotTrack === 'yes') {
            console.log('Analytics disabled due to Do Not Track preference');
            return;
        }

        // Get configuration from window object (set by build process)
        const config = (window as any).ANALYTICS_CONFIG;
        if (!config) {
            console.log('Analytics configuration not found');
            return;
        }

        this.config = {
            posthogKey: config.posthogKey && config.posthogKey !== '%VITE_POSTHOG_KEY%' ? config.posthogKey : undefined,
            posthogHost: config.posthogHost && config.posthogHost !== '%VITE_POSTHOG_HOST%' ? config.posthogHost : undefined,
            sentryDsn: config.sentryDsn && config.sentryDsn !== '%VITE_SENTRY_DSN%' ? config.sentryDsn : undefined,
            environment: config.environment || 'development'
        };

        this.initializePostHog();
        this.initializeSentry();
        this.isInitialized = true;
    }

    private async initializePostHog() {
        if (!this.config?.posthogKey || !this.config?.posthogHost) {
            console.log('PostHog not configured');
            return;
        }

        try {
            // Dynamically import PostHog
            const { default: posthog } = await import('posthog-js');
            
            posthog.init(this.config.posthogKey, {
                api_host: this.config.posthogHost,
                person_profiles: 'identified_only',
                capture_pageview: false, // We'll capture manually
                capture_pageleave: false,
                disable_session_recording: true, // Privacy-first approach
                respect_dnt: true,
                opt_out_capturing_by_default: false,
                loaded: (posthog) => {
                    this.posthog = posthog;
                    console.log('PostHog initialized');
                }
            });
        } catch (error) {
            console.error('Failed to initialize PostHog:', error);
        }
    }

    private async initializeSentry() {
        if (!this.config?.sentryDsn) {
            console.log('Sentry not configured');
            return;
        }

        try {
            // Dynamically import Sentry
            const * as Sentry from '@sentry/browser';
            
            Sentry.init({
                dsn: this.config.sentryDsn,
                environment: this.config.environment,
                beforeSend(event) {
                    // Filter out sensitive data
                    if (event.user) {
                        delete event.user.email;
                        delete event.user.id;
                    }
                    return event;
                },
                integrations: [
                    new Sentry.BrowserTracing({
                        tracingOrigins: ['localhost', 'infin.storo.biz.id']
                    })
                ],
                tracesSampleRate: this.config.environment === 'production' ? 0.1 : 1.0,
                sampleRate: this.config.environment === 'production' ? 0.1 : 1.0
            });

            this.sentry = Sentry;
            console.log('Sentry initialized');
        } catch (error) {
            console.error('Failed to initialize Sentry:', error);
        }
    }

    // Track events
    track(event: string, properties?: Record<string, any>) {
        if (!this.isInitialized || !this.posthog) return;

        try {
            // Filter out sensitive data
            const filteredProperties = this.filterSensitiveData(properties);
            
            this.posthog.capture(event, {
                ...filteredProperties,
                timestamp: new Date().toISOString(),
                environment: this.config?.environment
            });
        } catch (error) {
            console.error('Failed to track event:', error);
        }
    }

    // Identify users (without PII)
    identify(distinctId: string, properties?: Record<string, any>) {
        if (!this.isInitialized || !this.posthog) return;

        try {
            const filteredProperties = this.filterSensitiveData(properties);
            this.posthog.identify(distinctId, filteredProperties);
        } catch (error) {
            console.error('Failed to identify user:', error);
        }
    }

    // Set user properties
    setUserProperties(properties: Record<string, any>) {
        if (!this.isInitialized || !this.posthog) return;

        try {
            const filteredProperties = this.filterSensitiveData(properties);
            this.posthog.people.set(filteredProperties);
        } catch (error) {
            console.error('Failed to set user properties:', error);
        }
    }

    // Capture page views
    capturePageView(page: string, properties?: Record<string, any>) {
        if (!this.isInitialized || !this.posthog) return;

        try {
            this.posthog.capture('$pageview', {
                $current_url: window.location.href,
                page,
                ...this.filterSensitiveData(properties)
            });
        } catch (error) {
            console.error('Failed to capture page view:', error);
        }
    }

    // Capture errors
    captureError(error: Error, context?: Record<string, any>) {
        if (!this.isInitialized) return;

        // Send to Sentry if available
        if (this.sentry) {
            this.sentry.captureException(error, {
                tags: {
                    component: context?.component || 'unknown'
                },
                extra: this.filterSensitiveData(context)
            });
        }

        // Also track in PostHog for analytics
        if (this.posthog) {
            this.posthog.capture('error_occurred', {
                error_message: error.message,
                error_stack: error.stack,
                ...this.filterSensitiveData(context)
            });
        }
    }

    // Filter out sensitive data
    private filterSensitiveData(data?: Record<string, any>): Record<string, any> {
        if (!data) return {};

        const sensitiveKeys = [
            'password', 'apiKey', 'token', 'secret', 'key',
            'email', 'phone', 'ssn', 'creditCard', 'bankAccount'
        ];

        const filtered: Record<string, any> = {};
        
        for (const [key, value] of Object.entries(data)) {
            const isSensitive = sensitiveKeys.some(sensitiveKey => 
                key.toLowerCase().includes(sensitiveKey)
            );
            
            if (!isSensitive) {
                filtered[key] = value;
            }
        }

        return filtered;
    }

    // Check if analytics is enabled
    isEnabled(): boolean {
        return this.isInitialized && (!!this.posthog || !!this.sentry);
    }

    // Get analytics status
    getStatus() {
        return {
            enabled: this.isEnabled(),
            posthog: !!this.posthog,
            sentry: !!this.sentry,
            dntRespected: navigator.doNotTrack === '1' || navigator.doNotTrack === 'yes'
        };
    }
}

// Export singleton instance
export const analyticsService = new AnalyticsService();

// Export types
export type { AnalyticsEvent, AnalyticsConfig };

