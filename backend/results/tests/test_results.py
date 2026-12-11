import re
from datetime import date, time, timedelta
from decimal import Decimal

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from academics.models import AcademicSession, ClassArm, ClassSubject, Level, Subject, Term
from accounts.models import User
from attendance import services as att
from attendance.models import Mark, Register
from fees import services as fees
from fees.models import FeeItem, FeeRate
from fees.money import kobo
from people.models import Enrolment, Guardian, Staff, Student, StudentGuardian
from results.compute import class_results, ordinal, rank
from results.models import GradeBand, ScoreComponent
from schools.models import Membership, School, SchoolConfig

TODAY = timezone.localdate()


class Base(TestCase):
    def setUp(self):
        cache.clear()
        s = self.school = School.objects.create(name="Academia Elite School", subdomain="academia")
        self.session = AcademicSession.objects.create(school=s, name="2026/2027", starts_on=TODAY - timedelta(days=100),
                                                      ends_on=TODAY + timedelta(days=200))
        self.term = Term.objects.create(school=s, session=self.session, number=1, is_current=True,
                                        starts_on=TODAY - timedelta(days=60), ends_on=TODAY + timedelta(days=7))
        self.next_term = Term.objects.create(school=s, session=self.session, number=2,
                                             starts_on=TODAY + timedelta(days=30), ends_on=TODAY + timedelta(days=100))
        level = Level.objects.create(school=s, name="JSS2", order=2)
        self.arm = ClassArm.objects.create(school=s, level=level, name="A")
        self.clients = {}
        self.form = self.staff("miss.eze@x.ng", "Chioma", "Eze", ["teacher"])
        self.maths_teacher = self.staff("mr.obi@x.ng", "Ike", "Obi", ["teacher"])
        self.other_teacher = self.staff("mrs.ade@x.ng", "Bola", "Ade", ["teacher"])
        self.arm.form_teacher = self.form
        self.arm.save()
        self.english = ClassSubject.objects.create(school=s, class_arm=self.arm, teacher=self.form,
                                                   subject=Subject.objects.create(school=s, name="English"))
        self.maths = ClassSubject.objects.create(school=s, class_arm=self.arm, teacher=self.maths_teacher,
                                                 subject=Subject.objects.create(school=s, name="Mathematics"))
        self.kids = [self.kid(f, "Okafor") for f in ("Ada", "Bayo", "Chidi", "Dami")]
        self.comps = list(ScoreComponent.objects.filter(school=s))

    def staff(self, email, first, last, roles):
        user = User.objects.create_user(email, "Long-pass-word-1")
        Membership.objects.create(user=user, school=self.school, roles=roles)
        if {"proprietor", "principal", "bursar"} & set(roles):
            user.two_step_secret, user.two_step_enabled_at = "JBSWY3DPEHPK3PXP", user.date_joined
            user.save()
        api = APIClient(HTTP_X_SCHOOL="academia")
        api.force_login(user)
        member = Staff.objects.create(school=self.school, first_name=first, surname=last, user=user)
        self.clients[email] = api
        return member

    def api(self, staff):
        return self.clients[staff.user.email]

    def kid(self, first, last):
        st = Student.objects.create(school=self.school, first_name=first, surname=last, date_of_birth=date(2014, 3, 1))
        Enrolment.objects.create(school=self.school, student=st, session=self.session, class_arm=self.arm)
        return st

    def fill(self, cs, totals):
        """Give each kid scores adding up to the given totals (CA1, CA2, exam)."""
        api = self.api(self.form if cs == self.english else self.maths_teacher)
        entries = []
        for kid, total in zip(self.kids, totals):
            parts = [min(20, total), min(20, max(total - 20, 0)), max(total - 40, 0)]
            entries += [{"student": kid.pk, "component": c.pk, "value": v} for c, v in zip(self.comps, parts)]
        r = api.put(f"/api/results/sheets/{cs.pk}", {"scores": entries}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        return api


class AttendanceTests(Base):
    def test_take_the_register(self):
        SchoolConfig.objects.filter(school=self.school).update(register_late_after=time(23, 59, 59))
        api = self.api(self.form)
        ada, bayo, chidi, _ = self.kids
        r = api.post(f"/api/attendance/registers/{self.arm.pk}/{TODAY}",
                     {"marks": {str(ada.pk): "absent", str(bayo.pk): "late"}, "notes": {str(bayo.pk): "Bus was late"}},
                     format="json")
        self.assertEqual(r.status_code, 201, r.content)
        statuses = {s["name"]: s["status"] for s in r.json()["students"]}
        self.assertEqual(statuses, {"Ada Okafor": "absent", "Bayo Okafor": "late", "Chidi Okafor": "present",
                                    "Dami Okafor": "present"})
        self.assertFalse(r.json()["is_late"])

        [row] = api.get("/api/attendance").json()["classes"]
        self.assertEqual((row["state"], row["enrolled"], row["present"], row["absent"], row["late"]),
                         ("done", 4, 3, 1, 1))

        # Corrected later the same day: the audit log says what changed.
        api.post(f"/api/attendance/registers/{self.arm.pk}/{TODAY}", {"marks": {str(chidi.pk): "absent"}}, format="json")
        self.assertEqual(Register.objects.count(), 1)
        self.assertEqual(Mark.objects.get(student=ada).status, "present")
        from audit.models import AuditEvent

        change = AuditEvent.objects.get(action="attendance.register_changed")
        self.assertIn("Ada Okafor absent → present", change.summary)

    def test_who_can_take_it(self):
        url = f"/api/attendance/registers/{self.arm.pk}/{TODAY}"
        r = self.api(self.other_teacher).post(url, {"marks": {}}, format="json")
        self.assertEqual(r.json()["code"], "not_your_class")
        self.assertEqual(self.api(self.maths_teacher).post(url, {"marks": {}}, format="json").status_code, 201)
        principal = self.staff("dr.ibe@x.ng", "C", "Ibe", ["principal"])
        self.assertEqual(self.api(principal).get(url).status_code, 200)       # can look
        self.assertEqual(self.api(principal).post(url, {"marks": {}}, format="json").json()["code"], "not_allowed")
        bursar = self.staff("bursar@x.ng", "A", "Nwankwo", ["bursar"])
        self.assertEqual(self.api(bursar).get(url).status_code, 403)

    def test_rules(self):
        api = self.api(self.form)
        r = api.post(f"/api/attendance/registers/{self.arm.pk}/{TODAY + timedelta(days=1)}", {"marks": {}}, format="json")
        self.assertEqual(r.status_code, 400)
        outsider = Student.objects.create(school=self.school, first_name="X", surname="Y")
        r = api.post(f"/api/attendance/registers/{self.arm.pk}/{TODAY}", {"marks": {str(outsider.pk): "absent"}}, format="json")
        self.assertEqual(r.status_code, 400)
        r = api.post(f"/api/attendance/registers/{self.arm.pk}/{TODAY}", {"marks": {str(self.kids[0].pk): "asleep"}}, format="json")
        self.assertEqual(r.status_code, 400)
        # A register for a past day counts as late.
        api.post(f"/api/attendance/registers/{self.arm.pk}/{TODAY - timedelta(days=1)}", {"marks": {}}, format="json")
        self.assertTrue(Register.objects.get(date=TODAY - timedelta(days=1)).is_late)

    def test_streak_and_summary(self):
        ada = self.kids[0]
        request = type("R", (), {"user": self.form.user, "school": self.school, "tenant": self.school, "roles": ["teacher"],
                                 "META": {}})()
        for back, status in ((5, "present"), (4, "absent"), (3, "excused"), (2, "absent"), (1, "absent"), (0, "absent")):
            att.submit(request, self.arm, TODAY - timedelta(days=back), {ada.pk: status})
        self.assertEqual(att.absent_streak(ada), 3)
        summary = att.student_summary(ada, self.term)
        self.assertEqual((summary["days"], summary["present"], summary["absent"], summary["excused"], summary["percent"]),
                         (6, 1, 4, 1, 20))


class ScoreTests(Base):
    def test_new_school_has_split_and_scale(self):
        self.assertEqual([(c.name, c.max_score) for c in self.comps],
                         [("First test (CA 1)", 20), ("Second test (CA 2)", 20), ("Exam", 60)])
        self.assertEqual(GradeBand.objects.filter(school=self.school).first().grade, "A1")

    def test_teachers_enter_their_own_subject(self):
        ada = self.kids[0]
        one = [{"student": ada.pk, "component": self.comps[0].pk, "value": 17.5}]
        self.assertEqual(self.api(self.form).put(f"/api/results/sheets/{self.english.pk}", {"scores": one}, format="json").status_code, 200)
        r = self.api(self.maths_teacher).put(f"/api/results/sheets/{self.english.pk}", {"scores": one}, format="json")
        self.assertEqual(r.json()["code"], "not_your_class")
        self.assertEqual(self.api(self.other_teacher).get(f"/api/results/sheets/{self.english.pk}").status_code, 403)
        principal = self.staff("dr.ibe@x.ng", "C", "Ibe", ["principal"])
        grid = self.api(principal).get(f"/api/results/sheets/{self.english.pk}").json()
        self.assertFalse(grid["editable"])
        self.assertEqual(grid["students"][0]["scores"][str(self.comps[0].pk)], 17.5)
        r = self.api(principal).put(f"/api/results/sheets/{self.english.pk}", {"scores": one}, format="json")
        self.assertEqual(r.json()["code"], "not_your_subject")

    def test_score_rules(self):
        api = self.api(self.form)
        url = f"/api/results/sheets/{self.english.pk}"
        for bad in (21, -1, 17.25, "abc"):
            r = api.put(url, {"scores": [{"student": self.kids[0].pk, "component": self.comps[0].pk, "value": bad}]}, format="json")
            self.assertEqual(r.status_code, 400, bad)
        stranger = Student.objects.create(school=self.school, first_name="X", surname="Y")
        r = api.put(url, {"scores": [{"student": stranger.pk, "component": self.comps[0].pk, "value": 1}]}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_submit_needs_every_score_then_locks(self):
        api = self.api(self.form)
        api.put(f"/api/results/sheets/{self.english.pk}",
                {"scores": [{"student": self.kids[0].pk, "component": self.comps[0].pk, "value": 10}]}, format="json")
        r = api.post(f"/api/results/sheets/{self.english.pk}/submit")
        self.assertEqual(r.status_code, 400)
        self.assertIn("Bayo Okafor", r.json()["detail"])
        self.fill(self.english, [80, 70, 70, 40])
        self.assertEqual(api.post(f"/api/results/sheets/{self.english.pk}/submit").json()["status"], "submitted")
        r = api.put(f"/api/results/sheets/{self.english.pk}",
                    {"scores": [{"student": self.kids[0].pk, "component": self.comps[0].pk, "value": 1}]}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_split_rules(self):
        principal = self.api(self.staff("dr.ibe@x.ng", "C", "Ibe", ["principal"]))
        r = principal.post("/api/results/components", {"name": "Project", "max_score": 10}, format="json")
        self.assertEqual(r.status_code, 400)  # would make 110
        self.fill(self.english, [80, 70, 70, 40])
        r = principal.patch(f"/api/results/components/{self.comps[0].pk}", {"max_score": 10}, format="json")
        self.assertEqual(r.status_code, 400)  # students already have 20
        self.assertEqual(self.api(self.form).post("/api/results/components", {"name": "X", "max_score": 1}, format="json").status_code, 403)


class ReportCardTests(Base):
    def setUp(self):
        super().setUp()
        self.fill(self.english, [80, 70, 70, 40])
        self.fill(self.maths, [60, 90, 50, 30])

    def test_positions_grades_and_averages(self):
        self.assertEqual([ordinal(n) for n in (1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111)],
                         ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "101st", "111th"])
        self.assertEqual(rank({"a": 90, "b": 80, "c": 80, "d": 70, "e": None}), {"a": 1, "b": 2, "c": 2, "d": 4})
        res = class_results(self.arm, self.term)
        rows = {r["student"].first_name: r for r in res["students"]}
        self.assertEqual(rows["Ada"]["average"], Decimal("70.0"))
        self.assertEqual(rows["Bayo"]["average"], Decimal("80.0"))
        self.assertEqual((rows["Bayo"]["position"], rows["Ada"]["position"], rows["Chidi"]["position"],
                          rows["Dami"]["position"]), (1, 2, 3, 4))
        english = {s["subject"]: s for s in res["subjects"]}["English"]
        self.assertEqual(english["average"], Decimal("65.0"))
        self.assertEqual(english["positions"][self.kids[1].pk], 2)  # Bayo and Chidi tie on 70
        self.assertEqual(english["positions"][self.kids[2].pk], 2)
        ada_english = rows["Ada"]["subjects"][0]
        self.assertEqual((ada_english["total"], ada_english["grade"], ada_english["remark"]), (80, "A1", "Excellent"))
        self.assertEqual(rows["Dami"]["subjects"][1]["grade"], "F9")

    def test_broadsheet(self):
        body = self.api(self.form).get(f"/api/results/broadsheet?class_arm={self.arm.pk}").json()
        self.assertEqual([s["name"] for s in body["students"]], ["Bayo Okafor", "Ada Okafor", "Chidi Okafor", "Dami Okafor"])
        self.assertEqual(body["students"][0]["position"], "1st")
        self.assertEqual(self.api(self.other_teacher).get(f"/api/results/broadsheet?class_arm={self.arm.pk}").status_code, 403)
        bursar = self.staff("bursar@x.ng", "A", "Nwankwo", ["bursar"])
        self.assertEqual(self.api(bursar).get(f"/api/results/broadsheet?class_arm={self.arm.pk}").status_code, 403)

    def test_comments_and_card(self):
        ada = self.kids[0]
        form = self.api(self.form)
        r = form.put(f"/api/results/report-cards/{ada.pk}/comments",
                     {"teacher_comment": "Ada is attentive.", "ratings": {"Punctuality": 5, "Handwriting": 4}}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(form.put(f"/api/results/report-cards/{ada.pk}/comments", {"ratings": {"Punctuality": 9}},
                                  format="json").status_code, 400)
        self.assertEqual(form.put(f"/api/results/report-cards/{ada.pk}/comments", {"principal_comment": "x"},
                                  format="json").json()["code"], "not_allowed")
        self.assertEqual(self.api(self.maths_teacher).put(f"/api/results/report-cards/{ada.pk}/comments",
                                                          {"teacher_comment": "x"}, format="json").json()["code"], "not_form_teacher")

        # Ada owes ₦35,000.
        FeeRate.objects.create(school=self.school, term=self.term, fee_item=FeeItem.objects.create(school=self.school, name="Tuition"),
                               amount=kobo(100_000))
        mum = Guardian.objects.create(school=self.school, full_name="Ngozi Okafor")
        StudentGuardian.objects.create(school=self.school, student=ada, guardian=mum, relationship="mother", is_primary=True)
        fees.bill_term(None, self.term, [self.arm])
        fees.record_payment(None, mum, kobo(65_000), "cash")

        [card] = form.get(f"/api/results/report-cards?class_arm={self.arm.pk}&student={ada.pk}").json()["cards"]
        self.assertEqual((card["position"], card["in_class"], card["average"]), ("2nd", 4, 70.0))
        self.assertEqual(card["teacher_comment"], "Ada is attentive.")
        self.assertEqual(card["principal_comment"], "An excellent result. Keep up the hard work and good conduct.")
        self.assertEqual(card["fees_owed"], kobo(35_000))
        self.assertEqual(card["next_term"], str(self.next_term.starts_on))
        self.assertIn(["Punctuality", 5], card["affective"])
        self.assertEqual(card["student"]["age"], 12)

    def test_pdf(self):
        r = self.api(self.form).get(f"/api/results/report-cards?class_arm={self.arm.pk}&file=pdf")
        self.assertEqual((r.status_code, r["Content-Type"]), (200, "application/pdf"))
        body = b"".join(r.streaming_content) if r.streaming else r.content
        self.assertTrue(body.startswith(b"%PDF"))
        self.assertEqual(len(re.findall(rb"/Type /Page\b", body)), 4)  # one page per student
        self.assertIn("attachment", r["Content-Disposition"])

    def test_template(self):
        principal = self.api(self.staff("dr.ibe@x.ng", "C", "Ibe", ["principal"]))
        r = principal.put("/api/results/template", {"title": "End of term report", "show": {"photo": False},
                                                    "principalName": "Dr. Ibe"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual((r.json()["title"], r.json()["show"]["photo"], r.json()["show"]["position"]),
                         ("End of term report", False, True))
        self.assertEqual(principal.put("/api/results/template", {"header": "sideways"}, format="json").status_code, 400)
        self.assertEqual(principal.put("/api/results/template", {"colour_of_sky": 1}, format="json").status_code, 400)
        self.assertEqual(self.api(self.form).put("/api/results/template", {"title": "x"}, format="json").status_code, 403)


class NlinTests(Base):
    def test_nlin_filter(self):
        Student.objects.filter(pk=self.kids[0].pk).update(nlin="NG-12345678")
        admin = self.api(self.staff("ao@x.ng", "T", "Bello", ["admin_officer"]))
        self.assertEqual(admin.get("/api/students?no_nlin=true").json()["count"], 3)
