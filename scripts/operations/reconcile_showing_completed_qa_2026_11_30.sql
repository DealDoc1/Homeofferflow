-- Operational QA evidence only. No customer map/source or historical run reset.
do $review$
declare
  evidence constant jsonb := '{"document_id":"22ee6f9c-06d4-449c-ae9d-4c302b5960dc","completed_sha256":"c7df865aa7e3619bbd288d81aa93331705cb2ebcc7d9a2a69baf9a73da3b19ef","completion_message_id":"1a22cca8df17aa98","fields_sha256":"fb9a303670525c6719bd88e6283c99530910bd40a3d0c1eae70cc82a114233d7","pages":4,"initials":12,"dates":9,"visual_review":"passed","customer_map_promoted":false,"evidence_file":"docs/release-evidence/showing-completed-provider-review-2026-11-30.md"}'::jsonb;
  action_note constant text := 'The corrected broker, associate and long/Unicode completed-provider matrix now passes all four-page visual and geometry checks. Prepare a bounded coordinated release to promote only this reviewed customer signing map, with focused/full regression, source verification, fresh cost/capacity and canonical checks. Preserve historical packets; do not create another showing QA packet for these covered cases.';
  issue_note constant text := 'Replacement 22ee6f9c-06d4-449c-ae9d-4c302b5960dc completed both fictional signers; its four-page provider PDF passed visual review and independent 12-initial/9-date audit November 30. The lower historical customer map remains released, so this roadmap item stays in_progress/partial pending promotion. Expired predecessor and all buyer reservations are preserved.';
begin
  perform 1 from public.hof_qa_runs where id='763b8284-b720-47dd-941f-00906ae702c0' for update;
  perform 1 from public.hof_qa_scenarios where id='5d409d9a-98ae-40e1-9fa1-2da1251cb0bc' for update;
  perform 1 from public.hof_roadmap_items where id='c82a20d9-8021-480d-8928-cd904ac7e5dd' for update;
  if exists(select 1 from public.hof_qa_runs where id='763b8284-b720-47dd-941f-00906ae702c0'
            and status='passed' and notes::jsonb->'completed_review'=evidence)
     and exists(select 1 from public.hof_qa_scenarios where id='5d409d9a-98ae-40e1-9fa1-2da1251cb0bc'
            and current_status='passed' and coverage->'showing_completed_2026_11_30'=evidence)
     and exists(select 1 from public.hof_roadmap_items where id='c82a20d9-8021-480d-8928-cd904ac7e5dd'
            and status='in_progress' and qa_status='partial' and next_action=action_note
            and known_issues=issue_note and metadata->'showing_completed_2026_11_30'=evidence)
  then return; end if;

  if not exists(select 1 from public.hof_qa_runs q where id='763b8284-b720-47dd-941f-00906ae702c0'
                and md5(to_jsonb(q)::text)='29402a91b6dd7977094c2aa5c38ee52f')
     or not exists(select 1 from public.hof_qa_scenarios s where id='5d409d9a-98ae-40e1-9fa1-2da1251cb0bc'
                and md5(to_jsonb(s)::text)='7a7af83b593c044f6008280e1af8defd')
     or not exists(select 1 from public.hof_roadmap_items r where id='c82a20d9-8021-480d-8928-cd904ac7e5dd'
                and md5(to_jsonb(r)::text)='600dcff45294344fd0c1030521e92ac9')
  then raise exception 'Showing evidence changed since review; reconciliation refused'; end if;

  update public.hof_qa_runs set status='passed', completed_at='2026-11-30T14:10:00Z',
    evidence_ref=evidence->>'evidence_file',
    notes=(notes::jsonb || jsonb_build_object('phase','completed','provider_status','completed',
           'visual_review','passed','completed_review',evidence))::text
  where id='763b8284-b720-47dd-941f-00906ae702c0';
  update public.hof_qa_scenarios set current_status='passed', last_verified_at=now(),
    last_verified_release='txr-1508-2026-11-29-expired-replacement-v3',
    coverage=coverage || jsonb_build_object('showing_completed_2026_11_30',evidence), updated_at=now()
  where id='5d409d9a-98ae-40e1-9fa1-2da1251cb0bc';
  update public.hof_roadmap_items set next_action=action_note, known_issues=issue_note,
    metadata=metadata || jsonb_build_object('showing_completed_2026_11_30',evidence), updated_at=now()
  where id='c82a20d9-8021-480d-8928-cd904ac7e5dd';
end
$review$;
