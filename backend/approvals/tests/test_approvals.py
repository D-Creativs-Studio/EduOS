"""Result approvals (PRD APR-01 to APR-04, US-04) and the result lock
(FEE-06, US-03), through the API as the app will use them."""

from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from approvals import services as approvals
from approvals.models import Approval, ApprovalChain, ApprovalDecision
from audit.models import AuditEvent
from fees import services as fees
from fees.models import FeeItem, FeeRate
from fees.money import kobo
from people.models import Guardian, StudentGuardian
from plans.models import Plan
from results.models import ScoreSheet
from results.tests.test_results import Base
from schools.models import Membership, SchoolConfig


class ApprovalBase(Base):
    def setUp(self):
        super().setUp()
        self.hod = self.staff("hod@x.ng", "Emeka", "Okafor", ["hod", "teacher"])
        self.principal = self.staff("principal@x.ng", "Grace", "Ibe", ["principal"])
        self.proprietor = self.staff("owner@x.ng", "Chief", "Nnamdi", ["proprietor"])

    def submit(self, cs, totals=(80, 70, 70, 40)):
        api = self.fill(cs, totals)
        r = api.post(f"/api/results/sheets/{cs.pk}/submit")
        self.assertEqual(r.status_code, 200, r.content)
        return Approval.objects.get(object_id=ScoreSheet.objects.get(class_subject=cs).pk, status="pending")

    def decide(self, who, approval, action, reason="", step=None):
        body = {"action": action, "reason": reason}
        if step is not None:
            body["step"] = step
        return self.api(who).post(f"/api/approvals/{approval.pk}/decide", body, format="json")

    def sheet(self, cs):
        return ScoreSheet.objects.get(class_subject=cs, term=self.term)


class ChainTests(ApprovalBase):
    def test_hod_then_principal_then_publish(self):
        approval = self.submit(self.english)
        self.assertEqual([s["role"] for s in approval.steps], ["hod", "principal"])

        # The HOD's inbox has it; the principal's step isn't open yet.
        mine = self.api(self.hod).get("/api/approvals?mine=true").json()["approvals"]
        self.assertEqual([a["id"] for a in mine], [approval.pk])
        self.assertEqual(mine[0]["steps"][0]["state"], "waiting")
        self.assertEqual(self.api(self.principal).get("/api/approvals?mine=true").json()["approvals"], [])
        self.assertEqual(self.decide(self.principal, approval, "approve").status_code, 200)  # acting for the HOD
        approval.refresh_from_db()
        self.assertEqual(approval.step, 1)
        self.assertEqual(self.decide(self.hod, approval, "approve").json()["code"], "not_your_step")

        # Nothing is out for parents until the last approval.
        self.assertEqual(self.sheet(self.english).status, "submitted")
        r = self.decide(self.principal, approval, "approve", step=1)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["status"], "approved")
        self.assertEqual(self.sheet(self.english).status, "approved")

        # Every step says who acted, as what, and when (APR-04).
        decisions = list(ApprovalDecision.objects.filter(approval=approval))
        self.assertEqual([(d.step_label, d.action, d.decided_by_name, d.decided_as) for d in decisions],
                         [("Head of department", "approve", "principal@x.ng", "principal"),
                          ("Principal", "approve", "principal@x.ng", "principal")])
        self.assertTrue(all(d.decided_at for d in decisions))

        # Publishing needs every subject approved.
        r = self.api(self.principal).post("/api/results/publish", {"class_arm": self.arm.pk}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("Mathematics", r.json()["detail"])
        maths = self.submit(self.maths, (60, 90, 50, 30))
        self.decide(self.hod, maths, "approve")
        self.decide(self.principal, maths, "approve")
        self.assertEqual(self.api(self.hod).post("/api/results/publish", {"class_arm": self.arm.pk}, format="json")
                         .status_code, 403)
        r = self.api(self.principal).post("/api/results/publish", {"class_arm": self.arm.pk}, format="json")
        self.assertEqual(r.json(), {"published": 2})
        self.assertEqual(self.sheet(self.maths).status, "published")
        self.assertTrue(AuditEvent.objects.filter(action="results.published").exists())

    def test_reject_and_send_back_return_scores_to_the_teacher(self):
        approval = self.submit(self.english)
        self.assertEqual(self.decide(self.hod, approval, "reject").status_code, 400)  # a reason is needed
        r = self.decide(self.hod, approval, "reject", "Ada's exam is out of 60, not 80.")
        self.assertEqual(r.json()["status"], "rejected")
        sheet = self.sheet(self.english)
        self.assertEqual((sheet.status, sheet.returned_reason), ("returned", "Ada's exam is out of 60, not 80."))

        # The teacher sees why, corrects and sends it again: a new request.
        body = self.api(self.form).get(f"/api/results/sheets/{self.english.pk}").json()
        self.assertTrue(body["editable"])
        self.assertEqual(body["returned_reason"], "Ada's exam is out of 60, not 80.")
        self.assertEqual(body["approvals"][0]["decisions"][0]["action"], "reject")
        again = self.submit(self.english)
        self.assertNotEqual(again.pk, approval.pk)
        self.decide(self.hod, again, "approve")
        self.decide(self.principal, again, "send_back", "Check Dami's second test.")
        self.assertEqual(self.sheet(self.english).status, "returned")

    def test_who_may_act(self):
        approval = self.submit(self.english)
        # Teachers and the bursar don't approve results.
        self.assertEqual(self.decide(self.maths_teacher, approval, "approve").status_code, 403)
        bursar = self.staff("bursar@x.ng", "A", "Nwankwo", ["bursar"])
        self.assertEqual(self.decide(bursar, approval, "approve").json()["code"], "not_your_step")
        # An HOD only approves their own department's subjects.
        self.english.subject.department = "Languages"
        self.english.subject.save()
        self.hod.department = "Sciences"
        self.hod.save()
        r = self.decide(self.hod, approval, "approve")
        self.assertEqual(r.json()["code"], "not_your_step")
        self.assertIn("Languages", r.json()["detail"])
        self.hod.department = "languages "
        self.hod.save()
        self.assertEqual(self.decide(self.hod, approval, "approve").status_code, 200)
        # Two people on the same step: the second is told it moved on.
        r = self.decide(self.proprietor, approval, "approve", step=0)
        self.assertEqual(r.status_code, 400)

    def test_no_one_approves_their_own_scores(self):
        self.english.teacher = self.hod
        self.english.save()
        hod = self.api(self.hod)
        entries = [{"student": k.pk, "component": c.pk, "value": 10} for k in self.kids for c in self.comps]
        hod.put(f"/api/results/sheets/{self.english.pk}", {"scores": entries}, format="json")
        self.assertEqual(hod.post(f"/api/results/sheets/{self.english.pk}/submit").status_code, 200)
        approval = Approval.objects.get(status="pending")
        r = self.decide(self.hod, approval, "approve")
        self.assertEqual(r.json()["code"], "not_your_step")
        self.assertIn("someone else", r.json()["detail"])

    def test_schools_make_their_own_chains(self):
        principal = self.api(self.principal)
        body = principal.get("/api/approvals/chains").json()
        [starter] = body["chains"]
        self.assertEqual((starter["name"], [s["role"] for s in starter["steps"]]), ("Result approval", ["hod", "principal"]))

        bad = [{"steps": [{"role": "parent"}]}, {"steps": [{"role": "hod"}, {"role": "hod"}]}, {"steps": []},
               {"steps": [{"staff": 99999}]}, {"steps": [{"role": "hod", "staff": 1}]}]
        for steps in bad:
            r = principal.post("/api/approvals/chains", {"name": "X", "kind": "results", **steps}, format="json")
            self.assertEqual(r.status_code, 400, steps)
        self.assertEqual(self.api(self.hod).post("/api/approvals/chains", {"name": "X", "kind": "results",
                         "steps": [{"role": "principal"}]}, format="json").status_code, 403)

        # One school: the exams officer by name, then the proprietor. No acting for others.
        r = principal.post("/api/approvals/chains", {
            "name": "Exams office", "kind": "results", "remind_after_days": 1, "later_steps_can_act": False,
            "owner_can_act": False,
            "steps": [{"staff": self.form.pk, "label": "Exams officer"}, {"role": "proprietor"}]}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        chain = r.json()
        self.assertEqual(chain["steps"][1]["label"], "Proprietor")
        self.assertEqual(principal.post("/api/approvals/chains", {"name": "exams office", "kind": "results",
                         "steps": [{"role": "principal"}]}, format="json").status_code, 400)  # name taken

        # Results use whichever chain the school picks.
        r = principal.put("/api/results/settings", {"approval_chain": chain["id"]}, format="json")
        self.assertEqual(r.json()["approval_chain_name"], "Exams office")
        approval = self.submit(self.maths, (60, 90, 50, 30))
        self.assertEqual(approval.steps[0]["label"], "Exams officer")
        self.assertEqual(self.decide(self.hod, approval, "approve").status_code, 403)  # HOD isn't in this chain
        self.assertEqual(self.decide(self.proprietor, approval, "approve").json()["code"], "not_your_step")  # no acting for
        self.assertEqual(self.decide(self.form, approval, "approve").status_code, 200)
        self.assertEqual(self.decide(self.proprietor, approval, "approve").json()["status"], "approved")
        self.assertEqual(ApprovalDecision.objects.filter(approval=approval).first().decided_as, "named")

        # Changing a chain reaches only new requests.
        english = self.submit(self.english)
        principal.patch(f"/api/approvals/chains/{chain['id']}", {"steps": [{"role": "principal"}]}, format="json")
        english.refresh_from_db()
        self.assertEqual(len(english.steps), 2)
        self.assertEqual(principal.delete(f"/api/approvals/chains/{chain['id']}").status_code, 400)  # results use it

        # No chain: scores wait for the principal to publish.
        principal.put("/api/results/settings", {"approval_chain": None}, format="json")
        principal.post(f"/api/results/sheets/{self.english.pk}/reopen", {"reason": "Redo"}, format="json")
        self.fill(self.english, (80, 70, 70, 40)).post(f"/api/results/sheets/{self.english.pk}/submit")
        self.assertEqual(self.sheet(self.english).status, "submitted")
        self.assertFalse(Approval.objects.filter(status="pending").exists())
        r = principal.post("/api/results/publish", {"class_arm": self.arm.pk}, format="json")
        self.assertEqual(r.json(), {"published": 2})

    def test_publish_when_approved(self):
        self.api(self.principal).put("/api/results/settings", {"publish_when_approved": True}, format="json")
        approval = self.submit(self.english)
        self.decide(self.hod, approval, "approve")
        self.decide(self.principal, approval, "approve")
        self.assertEqual(self.sheet(self.english).status, "published")

    def test_self_approval_is_the_schools_choice(self):
        chain = ApprovalChain.objects.get(school=self.school)
        chain.allow_self_approval, chain.steps = True, [{"role": "teacher"}]
        chain.save()
        approval = self.submit(self.english)
        self.assertEqual(self.decide(self.form, approval, "approve").json()["status"], "approved")

    def test_reminders(self):
        received = []
        approvals.approval_reminder_due.connect(lambda sender, approval, roles, **kw: received.append(roles),
                                                weak=False, dispatch_uid="test-reminders")
        try:
            approval = self.submit(self.english)
            now = timezone.now()
            self.assertEqual(approvals.send_reminders(now + timedelta(days=1)), 0)
            self.assertEqual(approvals.send_reminders(now + timedelta(days=2, minutes=1)), 1)
            self.assertEqual(approvals.send_reminders(now + timedelta(days=3)), 0)  # not again so soon
            self.assertEqual(approvals.send_reminders(now + timedelta(days=4, minutes=2)), 1)
            self.assertEqual(received, [["hod"], ["hod"]])
            # The next step starts its own clock.
            self.decide(self.hod, approval, "approve")
            approval.refresh_from_db()
            self.assertEqual(approvals.send_reminders(approval.step_started_at + timedelta(days=2, minutes=1)), 1)
            self.assertEqual(received[-1], ["principal"])
        finally:
            approvals.approval_reminder_due.disconnect(dispatch_uid="test-reminders")

    def test_reopen(self):
        approval = self.submit(self.english)
        principal = self.api(self.principal)
        url = f"/api/results/sheets/{self.english.pk}/reopen"
        self.assertEqual(principal.post(url, {}, format="json").status_code, 400)
        self.assertEqual(self.api(self.hod).post(url, {"reason": "x"}, format="json").status_code, 403)
        r = principal.post(url, {"reason": "Wrong class list."}, format="json")
        self.assertEqual(r.json(), {"status": "returned", "returned_reason": "Wrong class list."})
        approval.refresh_from_db()
        self.assertEqual(approval.status, "cancelled")

    def test_package_without_approval_chains(self):
        sub = self.school.subscription
        sub.plan = Plan.objects.get(code="starter")
        sub.save()
        self.fill(self.english, (80, 70, 70, 40)).post(f"/api/results/sheets/{self.english.pk}/submit")
        self.fill(self.maths, (60, 90, 50, 30)).post(f"/api/results/sheets/{self.maths.pk}/submit")
        self.assertFalse(Approval.objects.exists())
        self.assertEqual(self.api(self.hod).get("/api/approvals").json()["code"], "upgrade_required")
        # The principal publishing is the approval.
        r = self.api(self.principal).post("/api/results/publish", {"class_arm": self.arm.pk}, format="json")
        self.assertEqual(r.json(), {"published": 2})


class LockTests(ApprovalBase):
    def setUp(self):
        super().setUp()
        SchoolConfig.objects.filter(school=self.school).update(results_chain=None)  # the principal publishes
        for cs, totals in ((self.english, (80, 70, 70, 40)), (self.maths, (60, 90, 50, 30))):
            self.fill(cs, totals).post(f"/api/results/sheets/{cs.pk}/submit")
        self.ada = self.kids[0]
        self.mum = Guardian.objects.create(school=self.school, full_name="Ngozi Okafor")
        StudentGuardian.objects.create(school=self.school, student=self.ada, guardian=self.mum, relationship="mother",
                                       is_primary=True)
        user = User.objects.create_user("ngozi@x.ng", "Long-pass-word-1")
        Membership.objects.create(user=user, school=self.school, roles=["parent"])
        self.mum.user = user
        self.mum.save()
        self.parent = APIClient(HTTP_X_SCHOOL="academia")
        self.parent.force_login(user)
        FeeRate.objects.create(school=self.school, term=self.term, amount=kobo(100_000),
                               fee_item=FeeItem.objects.create(school=self.school, name="Tuition"))
        fees.bill_term(None, self.term, [self.arm])
        self.card = f"/api/results/mine/{self.ada.pk}"

    def publish(self):
        r = self.api(self.principal).post("/api/results/publish", {"class_arm": self.arm.pk}, format="json")
        self.assertEqual(r.status_code, 200, r.content)

    def test_hidden_until_published(self):
        self.assertEqual(self.parent.get(self.card).json()["code"], "not_published")
        self.assertEqual(self.parent.get("/api/results/mine").json()["students"][0]["terms"], [])
        self.publish()
        body = self.parent.get(self.card).json()
        self.assertEqual((body["student"]["name"], body["average"], body["position"]), ("Ada Okafor", 70.0, "2nd"))
        # Only their own children.
        self.assertEqual(self.parent.get(f"/api/results/mine/{self.kids[1].pk}").status_code, 404)
        # A subject sent back after publishing leaves the parents' card.
        self.api(self.principal).post(f"/api/results/sheets/{self.maths.pk}/reopen", {"reason": "Typo"}, format="json")
        self.assertEqual([s["subject"] for s in self.parent.get(self.card).json()["subjects"]], ["English"])
        # Parents can't use staff screens.
        self.assertEqual(self.parent.get(f"/api/results/report-cards?class_arm={self.arm.pk}").status_code, 403)

    def test_fee_rule(self):
        self.publish()
        self.assertEqual(self.parent.get(self.card).status_code, 200)  # off by default
        owner = self.api(self.proprietor)
        self.assertEqual(self.api(self.staff("bursar@x.ng", "A", "N", ["bursar"])).put(
            "/api/results/settings", {"lock_for_fees": True}, format="json").status_code, 403)
        r = owner.put("/api/results/settings", {"lock_for_fees": True, "lock_min_owed": 5000}, format="json")
        self.assertEqual((r.json()["lock_for_fees"], r.json()["lock_min_owed"]), (True, kobo(5000)))

        r = self.parent.get(self.card)
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.json()["code"], "results_locked")
        self.assertIn("₦100,000", r.json()["detail"])
        listed = self.parent.get("/api/results/mine").json()["students"][0]["terms"][0]
        self.assertEqual(listed["on_hold"]["owed"], kobo(100_000))

        # Staff still see it, marked as held.
        [card] = self.api(self.form).get(f"/api/results/report-cards?class_arm={self.arm.pk}&student={self.ada.pk}").json()["cards"]
        self.assertEqual(card["on_hold"]["by"], "fees")
        held = owner.get("/api/results/holds").json()["held"]
        self.assertEqual(len(held), 4)  # every child owes

        # Owing no more than the school's minimum is fine.
        fees.record_payment(None, self.mum, kobo(96_000), "transfer")
        self.assertEqual(self.parent.get(self.card).status_code, 200)

    def test_opens_as_soon_as_paid(self):
        self.publish()
        SchoolConfig.objects.filter(school=self.school).update(lock_results_for_fees=True)
        self.assertEqual(self.parent.get(self.card).status_code, 403)
        fees.record_payment(None, self.mum, kobo(100_000), "transfer")
        self.assertEqual(self.parent.get(self.card).status_code, 200)

    def test_unlock_by_hand_needs_a_reason(self):
        self.publish()
        SchoolConfig.objects.filter(school=self.school).update(lock_results_for_fees=True)
        owner = self.api(self.proprietor)
        self.assertEqual(owner.post("/api/results/unlocks", {"student": self.ada.pk}, format="json").status_code, 400)
        self.assertEqual(self.api(self.hod).post("/api/results/unlocks", {"student": self.ada.pk, "reason": "x"},
                                                 format="json").status_code, 403)
        r = owner.post("/api/results/unlocks", {"student": self.ada.pk, "reason": "Scholarship paperwork pending"},
                       format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(self.parent.get(self.card).status_code, 200)
        event = AuditEvent.objects.get(action="results.unlocked")
        self.assertIn("Scholarship paperwork pending", event.summary)
        self.assertEqual(len(owner.get("/api/results/holds").json()["held"]), 3)

    def test_lock_by_hand(self):
        self.publish()
        bursar = self.api(self.staff("bursar@x.ng", "A", "N", ["bursar"]))
        r = bursar.post("/api/results/holds", {"student": self.ada.pk, "term": self.term.pk,
                                               "reason": "Cheque bounced", "until_paid": True}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(self.parent.get(self.card).json()["code"], "results_locked")
        # An until_paid lock lifts itself once nothing is owed.
        fees.record_payment(None, self.mum, kobo(100_000), "transfer")
        self.assertEqual(self.parent.get(self.card).status_code, 200)
        # A plain lock holds whatever is paid, until someone opens it.
        bursar.post("/api/results/holds", {"student": self.ada.pk, "reason": "See the principal"}, format="json")
        r = self.parent.get(self.card)
        self.assertEqual(r.json()["detail"], "This term's results are on hold. Please contact the school.")
        bursar.post("/api/results/unlocks", {"student": self.ada.pk, "reason": "Seen the principal"}, format="json")
        self.assertEqual(self.parent.get(self.card).status_code, 200)
