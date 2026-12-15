#!/usr/bin/env python3
"""Upload media/car-free-check-demo.mp4 to YouTube as a public video.

usage: scripts/upload_youtube.py [--whoami]
Uses the saved OAuth token in ~/.config/youtube-upload/token.json (youtube.upload scope).
--whoami prints the channel the token belongs to and uploads nothing.
"""
import json
import pathlib
import sys

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

ROOT = pathlib.Path(__file__).resolve().parent.parent
TOKEN = pathlib.Path.home() / ".config/youtube-upload/token.json"

info = json.loads(TOKEN.read_text())
creds = Credentials.from_authorized_user_info(info, info["scopes"])
if not creds.valid:
    creds.refresh(Request())
    TOKEN.write_text(creds.to_json())
yt = build("youtube", "v3", credentials=creds)

me = yt.channels().list(part="snippet", mine=True).execute()["items"][0]
print("CHANNEL", me["id"], me["snippet"]["title"], flush=True)
if "--whoami" in sys.argv:
    sys.exit()

body = {
    "snippet": {
        "title": "Car-Free Check: can you get there without a car? (AWS Amplify your Ideas Competition)",
        "description": (
            "#AWSAmplifyCompetition\n"
            "Car-Free Check, made for the AWS Amplify your Ideas Competition (category: Social Good).\n"
            "For people in Mercer County, NJ without a car: check a trip by bus or train at the hour you need it, "
            "see how it compares with driving, and see when service near you stops.\n\n"
            "Live app: https://preview-dcan--car-free-check.amplify.app\n"
            "Code: https://github.com/xbill9/car-free-check\n\n"
            "Built with the AWS Amplify skill in the AWS Agent Toolkit, deployed on AWS Amplify, with Amazon Location Service. "
            "Narration voiced with Amazon Polly. Scheduled service only; buses run late."
        ),
        "categoryId": "28",
        "tags": ["AWS Amplify", "Amazon Location Service", "AWSAmplifyCompetition", "transit", "Next.js", "social good"],
    },
    "status": {"privacyStatus": "public", "selfDeclaredMadeForKids": False},
}
media = MediaFileUpload(str(ROOT / "media/car-free-check-demo.mp4"), resumable=True)
r = yt.videos().insert(part="snippet,status", body=body, media_body=media).execute()
s = yt.videos().list(part="status", id=r["id"]).execute()["items"][0]["status"]
print("VIDEO", f"https://youtu.be/{r['id']}", s, flush=True)
