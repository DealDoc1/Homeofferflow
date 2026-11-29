from pathlib import Path
import importlib.util
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
API = (ROOT / "api" / "fsbo-lead.py").read_text(encoding="utf-8")
ADMIN = (ROOT / "api" / "admin-dashboard.py").read_text(encoding="utf-8")
INDEX = (ROOT / "index.html").read_text(encoding="utf-8")
SELLERS = (ROOT / "sellers.html").read_text(encoding="utf-8")
FSBO_GUIDE = (ROOT / "texas-fsbo-guide.html").read_text(encoding="utf-8")
FSBO_GUIDE_METRICS = (ROOT / "assets" / "fsbo-guide-metrics.js").read_text(encoding="utf-8")
RECEIPT_CHANNEL = (ROOT / "assets" / "receipt-funnel-channel.js").read_text(encoding="utf-8")
ACQUISITION_CHANNEL = (ROOT / "assets" / "acquisition-channel.js").read_text(encoding="utf-8")


class FsboLandingFunnelTests(unittest.TestCase):
    def test_private_fsbo_intake_progress_is_available_as_aggregate_only(self):
        self.assertIn('"fsbo_intake_opened": "opened"', API)
        self.assertIn('"fsbo_package_selected": "selected"', API)
        self.assertIn('"fsbo_request_saved": "saved"', API)
        self.assertIn('"fsbo_address_started": "started"', API)
        self.assertIn('"fsbo_email_started": "started"', API)
        self.assertIn('"fsbo_request_save_failed": "failed"', API)
        self.assertIn("FSBO Seller Request Submission Started", INDEX)
        self.assertIn("FSBO Seller Address Started", INDEX)
        self.assertIn("FSBO Seller Email Started", INDEX)
        self.assertIn("sellerIntakeEventCounts", ADMIN)
        self.assertIn("sellerPackageSelectionCounts", ADMIN)
    def test_public_endpoint_only_accepts_allowlisted_aggregate_events(self):
        self.assertIn("FSBO_LANDING_EVENT_TYPES", API)
        self.assertIn("def _record_fsbo_landing_event(data):", API)
        self.assertIn('"fsbo_landing_viewed": "viewed"', API)
        self.assertIn('"fsbo_landing_cta_selected": "selected"', API)
        self.assertIn('"fsbo_support_paths_expanded": "expanded"', API)
        self.assertIn('"fsbo_guide_viewed": "viewed"', API)
        self.assertIn('"fsbo_guide_cta_selected": "selected"', API)
        self.assertIn('"pwa_seller_plan_opened": "opened"', API)
        self.assertIn('"fsbo_provider_directory_opened": "opened"', API)
        self.assertIn("Unsupported seller landing event.", API)
        self.assertIn("Unsupported seller package.", API)
        self.assertIn("'fsbo_landing_event'", API)
        self.assertIn('else "seller_landing"', API)
        self.assertIn('allowed_surfaces = {"seller_landing", "seller_receipt", "fsbo_guide", "fsbo_closing_checklist", "pwa_seller_plan", "fsbo_provider_directory"}', API)
        self.assertIn("body.surface = 'seller_receipt'", RECEIPT_CHANNEL)
        self.assertIn('"pwa_seller_plan"', API)
        self.assertIn('"fsbo_guide"', API)

    def test_seller_save_status_is_visible_when_it_has_a_message(self):
        self.assertIn("#fsboSellerStatus:not(:empty) { display:block; }", INDEX)
        self.assertIn('id="fsboSellerStatus" class="platform-status" role="status"', INDEX)

    def test_unattributed_seller_funnel_events_use_safe_defaults(self):
        spec = importlib.util.spec_from_file_location("fsbo_landing", ROOT / "api" / "fsbo-lead.py")
        api = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(api)
        recorded = []
        with patch.object(api, "_record_partner_checkout_event", side_effect=lambda *args: recorded.append(args)):
            api._record_fsbo_landing_event({
                "event_type": "fsbo_landing_viewed",
                "service_level": "free_intake",
            })
        self.assertEqual(recorded[0][3]["channel"], "unspecified")
        self.assertEqual(recorded[0][3]["surface"], "seller_landing")

    def test_build_readiness_seller_funnel_channel_is_accepted_and_reported(self):
        spec = importlib.util.spec_from_file_location("fsbo_landing_build_readiness", ROOT / "api" / "fsbo-lead.py")
        api = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(api)
        recorded = []
        with patch.object(api, "_record_partner_checkout_event", side_effect=lambda *args: recorded.append(args)):
            api._record_fsbo_landing_event({
                "event_type": "fsbo_landing_viewed",
                "service_level": "free_intake",
                "channel": "build_readiness",
            })
        self.assertEqual(recorded[0][3]["channel"], "build_readiness")
        self.assertIn('"direct", "homepage", "organic", "pwa_shortcut", "build_readiness"', ADMIN)

    def test_fsbo_guide_records_aggregate_views_and_free_plan_clicks_only(self):
        self.assertIn('/assets/fsbo-guide-metrics.js', FSBO_GUIDE)
        self.assertIn("record('fsbo_guide_viewed')", FSBO_GUIDE_METRICS)
        self.assertIn("record('fsbo_guide_cta_selected')", FSBO_GUIDE_METRICS)
        self.assertIn('data-fsbo-package-cta', FSBO_GUIDE)
        self.assertIn("new URL(link.href, window.location.origin).searchParams.get('seller_package')", FSBO_GUIDE_METRICS)
        self.assertIn("service_level: packageKey", FSBO_GUIDE_METRICS)
        self.assertIn("'launch_kit'", FSBO_GUIDE_METRICS)
        self.assertIn("'offer_review'", FSBO_GUIDE_METRICS)
        self.assertIn("sessionStorage.getItem(key)", FSBO_GUIDE_METRICS)
        self.assertIn("request_type: 'fsbo_landing_event'", FSBO_GUIDE_METRICS)
        self.assertIn("service_level: 'free_intake'", FSBO_GUIDE_METRICS)
        self.assertIn("medium === 'organic_content'", FSBO_GUIDE_METRICS)
        self.assertIn('channel,', FSBO_GUIDE_METRICS)
        self.assertNotIn("utm_source", FSBO_GUIDE_METRICS)
        self.assertNotIn("location.href", FSBO_GUIDE_METRICS)

    def test_seller_page_records_each_aggregate_stage_once_per_browser_session(self):
        self.assertIn("Get my free seller plan", SELLERS)
        self.assertIn("Two details to begin: your property address and email.", SELLERS)
        self.assertIn("Get your free seller plan immediately—no payment or commitment.", SELLERS)
        self.assertIn("recordAggregateFunnelEvent", SELLERS)
        self.assertIn("sessionStorage.getItem(key)", SELLERS)
        self.assertIn("request_type: 'fsbo_landing_event'", SELLERS)
        self.assertIn("event_type: eventType", SELLERS)
        self.assertIn("fsbo_landing_viewed", SELLERS)
        self.assertIn("fsbo_landing_cta_selected", SELLERS)
        self.assertIn("fsbo_support_paths_expanded", SELLERS)
        self.assertIn("sellerLandingSupportPathsExpandedCount", ADMIN)
        self.assertIn("keepalive: true", SELLERS)
        self.assertIn("/assets/acquisition-channel.js", SELLERS)
        self.assertIn("window.hofAcquisitionChannel?.()||'direct'", SELLERS)
        self.assertIn("medium === 'installed_app' || source === 'pwa_shortcut'", ACQUISITION_CHANNEL)
        self.assertIn("medium === 'organic_content' || source === 'organic'", ACQUISITION_CHANNEL)
        self.assertIn("body?.request_type==='fsbo_landing_event'", SELLERS)
        self.assertIn("source === 'homeofferflow_admin' && outreachChannels.has(medium)", ACQUISITION_CHANNEL)
        self.assertIn("channel: landingChannel", SELLERS)
        self.assertIn("/assets/receipt-funnel-channel.js", SELLERS)
        self.assertIn("seller_receipt", API)
        self.assertIn("direct_outreach", API)
        self.assertEqual(SELLERS.count("const originalFetch=window.fetch.bind(window);"), 1)

    def test_admin_returns_aggregate_conversion_without_public_details(self):
        for expected in (
            '"sellerLandingViewCount"',
            '"sellerLandingCtaCount"',
            '"sellerLandingCtaRate"',
            '"sellerLandingViewCountsByChannel"',
            '"sellerLandingCtaCountsByChannel"',
            '"sellerLandingCtaRatesByChannel"',
            '"sellerLandingViewCountsBySurface"',
            '"sellerLandingCtaCountsBySurface"',
            '"sellerLandingCtaRatesBySurface"',
            '"sellerLandingSupportPathsExpandedCountsByChannel"',
            '"sellerLandingPackageCtaCounts"',
            "seller_landing_event_types",
            "seller_landing_package_cta_counts",
        ):
            self.assertIn(expected, ADMIN)
        self.assertIn("sellerLandingViewCount", INDEX)
        self.assertIn("adminLandingEventRate(metrics.sellerLandingCtaCount, metrics.sellerLandingViewCount)", INDEX)
        self.assertIn("Landing-path interest:", INDEX)
        self.assertIn("Seller channels:", INDEX)
        self.assertIn('"fsboGuideViewCount"', ADMIN)
        self.assertIn('"fsboGuideCtaCount"', ADMIN)
        self.assertIn('"fsboGuidePackageCtaCounts"', ADMIN)
        self.assertIn('"fsboGuideViewCountsByChannel"', ADMIN)
        self.assertIn('"fsboGuideCtaCountsByChannel"', ADMIN)
        self.assertIn('"fsboGuideCtaRatesByChannel"', ADMIN)
        self.assertIn('"fsboGuideCtaRate"', ADMIN)
        self.assertIn("Texas FSBO Guide Funnel", INDEX)
        self.assertIn("Guide channel activity:", INDEX)
        self.assertIn("fsboGuidePackageCtaCounts", INDEX)

    def test_seller_pwa_shortcut_is_aggregate_only_and_admin_measurable(self):
        self.assertIn("hof_pwa_seller_plan_shortcut_recorded", INDEX)
        self.assertIn("event_type: 'pwa_seller_plan_opened'", INDEX)
        self.assertIn('"pwaSellerPlanShortcutCount"', ADMIN)
        self.assertIn("pwa_seller_plan_shortcut_count", ADMIN)

    def test_private_intake_preserves_an_allowlisted_campaign_channel(self):
        self.assertIn("const fsboCampaignChannels = new Set(['direct','homepage','organic','pwa_shortcut','build_readiness','direct_outreach','email','seller_receipt','social','referral','local_event','print']);", INDEX)
        self.assertIn("function fsboCampaignChannel()", INDEX)
        self.assertIn("const fsboCampaignChannelKey = 'hof_seller_landing_channel';", INDEX)
        self.assertIn("sessionStorage.getItem(fsboCampaignChannelKey)", INDEX)
        self.assertIn("acquisition_channel: fsboCampaignChannel()", INDEX)
        self.assertIn("sessionStorage.setItem('hof_seller_landing_channel',channel)", SELLERS)
        self.assertIn("source === 'homeofferflow_admin' && fsboCampaignChannels.has(medium)", INDEX)
        self.assertIn("channel:fsboCampaignChannel()", INDEX)

    def test_saved_seller_plan_can_offer_selected_provider_discovery_without_tracking_personal_data(self):
        self.assertIn("window.openFsboProviderDirectory = function openFsboProviderDirectory()", INDEX)
        self.assertIn("event_type: 'fsbo_provider_directory_opened'", INDEX)
        self.assertIn("window.location.assign('/directory?' + query.toString())", INDEX)
        self.assertIn("function fsboProviderDirectoryButtonLabel()", INDEX)
        self.assertIn("selectedPartners.length !== 1", INDEX)
        self.assertIn("Browse ${label} providers", INDEX)
        self.assertIn("Browse available providers", INDEX)
        self.assertIn('"fsboProviderDirectoryOpenCount"', ADMIN)

    def test_launch_kit_has_a_quiet_fit_cue_for_ready_to_launch_sellers(self):
        self.assertIn('Best for sellers ready to launch', SELLERS)
        self.assertIn('className=\'tier-badge\'', SELLERS)

    def test_seller_support_catalog_starts_focused_before_javascript_runs(self):
        self.assertIn('.tiers .tier:nth-child(n+4){display:none}', SELLERS)
        self.assertIn('.tiers.show-all .tier:nth-child(n+4){display:block}', SELLERS)
        self.assertIn('<noscript><style>.tiers .tier:nth-child(n+4){display:block}</style></noscript>', SELLERS)
        self.assertNotIn('.seller-tier-grid .tier:nth-child(n+4){display:none}', SELLERS)

    def test_selected_seller_path_is_brought_to_the_front_of_the_catalog_including_the_free_email_return(self):
        self.assertIn("free_intake:'Free Seller Intake'", SELLERS)
        self.assertIn("flat_fee_mls:'Flat-Fee MLS Interest'", SELLERS)
        self.assertIn("grid.prepend(card)", SELLERS)
        self.assertIn("badge.textContent='Your selected path'", SELLERS)

    def test_seller_question_one_keeps_four_sale_stages_visually_balanced(self):
        self.assertIn('#seller-question-one + .lead + .grid { grid-template-columns:repeat(4,minmax(0,1fr)); }', SELLERS)
        self.assertIn('@media(max-width:960px) { #seller-question-one + .lead + .grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }', SELLERS)


if __name__ == "__main__":
    unittest.main()
