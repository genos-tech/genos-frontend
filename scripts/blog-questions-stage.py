"""Stages agent questions for the blog picture (MIP-3319), in the api's Django shell.

Run it with `python manage.py shell` of a LOCAL demo stack, after the demo sign-in. It fills
the throwaway demo team with three demo questions on demo tasks: two open (one with options,
one with a text box) and one already answered. Sam Taylor style demo data, nothing real.
Reads TEAM_ID, USER_ID and LANG from the environment of the shell command line.
"""

import datetime
import os

from django.utils import timezone

from origin.models.task.task_models import TaskComments, TaskMaster
from origin.models.task.task_question_models import TaskQuestion

team_id, user_id, lang = os.environ["TEAM_ID"], os.environ["USER_ID"], os.environ["LANG_CODE"]
TEXT = {
    "en": [
        ("Investigate slow homepage load", "Test the fix on staging first, or ship it today?",
         ["Staging first", "Ship today"], "Staging first", 2, "", "", ""),
        ("Update the footer links", "What should the footer say about the new pricing page?",
         [], "", 0, "", "", ""),
        ("Fix the broken checkout redirect", "Roll back the redirect change, or patch it forward?",
         ["Roll back", "Patch forward"], "", 0, "Roll back", "Claude Code terminal", ""),
    ],
    "ja": [
        ("Investigate slow homepage load", "修正はまずステージングで試しますか、それとも今日リリースしますか?",
         ["ステージングで先に試す", "今日リリース"], "ステージングで先に試す", 2, "", "", ""),
        ("Update the footer links", "新しい料金ページについて、フッターに何と書きますか?",
         [], "", 0, "", "", ""),
        ("Fix the broken checkout redirect", "リダイレクトの変更は元に戻しますか、それとも修正を重ねますか?",
         ["元に戻す", "修正を重ねる"], "", 0, "元に戻す", "Claude Code ターミナル", ""),
    ],
}[lang]

today = datetime.date.today()
for title, text, options, rec, due_in, answer, where, _ in TEXT:
    task = TaskMaster.objects.filter(team_id=team_id, title__icontains=title).order_by("task_id").first()
    if task is None:
        # The demo seed may word a title differently: fall back to the next task of the team.
        task = TaskMaster.objects.filter(team_id=team_id, is_deleted=False).order_by("task_id")[len(TEXT)]
    last = TaskComments.objects.filter(task=task).order_by("-comment_id").first()
    comment_id = (last.comment_id if last else 0) + 1
    TaskComments.objects.create(
        task=task,
        sender=None,
        comment_id=comment_id,
        comment_body=[
            {"type": "paragraph", "content": [{"type": "text", "text": text, "styles": {}}]}
        ],
    )
    row = TaskQuestion(
        team_id=team_id,
        task=task,
        comment_id=comment_id,
        asked_by=None,
        decider_id=user_id,
        question=text,
        options=options,
        recommendation=rec,
        due_date=today + datetime.timedelta(days=due_in) if due_in else None,
    )
    if answer:
        row.answered_at = timezone.now() - datetime.timedelta(hours=3)
        row.answer_option = answer
        row.answered_by_id = user_id
        row.answered_where = where
    row.save()
print("staged", TaskQuestion.objects.filter(team_id=team_id).count())
