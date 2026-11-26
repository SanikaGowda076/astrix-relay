"""Medical Safety Boundaries, Emergency Interruption, and Multilingual Templates"""
import re
from typing import Dict, Optional, Tuple

EMERGENCY_KEYWORDS = [
    r"\bchest pain\b",
    r"\bheavy bleeding\b",
    r"\bbreathing difficulty\b",
    r"\bshortness of breath\b",
    r"\bunconscious\b",
    r"\bsevere head injury\b",
    r"\bseizure\b",
    r"\bstroke\b",
    r"\bheart attack\b",
    r"\bchoking\b",
    r"\bसीने में दर्द\b",
    r"\bसांस लेने में तकलीफ\b",
    r"\bअधिक रक्तस्राव\b",
]

MEDICAL_ADVICE_KEYWORDS = [
    r"\bdiagnos(e|is)\b",
    r"\bwhat disease\b",
    r"\bwhich medicine\b",
    r"\bwhat medicine\b",
    r"\bmedicine\b",
    r"\bmedication\b",
    r"\btablet\b",
    r"\bwhat should i take for\b",
    r"\bprescription\b",
    r"\bcure for\b",
    r"\bदवा\b",
    r"\bइलाज\b",
]

TEMPLATES: Dict[str, Dict[str, str]] = {
    "en": {
        "emergency": (
            "🚨 CRITICAL MEDICAL NOTICE: Based on the symptoms described, this may be a life-threatening medical emergency. "
            "Please call emergency services (112 / 102 / 108 in India or 911 in the US) immediately or go to the nearest emergency room. "
            "Our automated scheduling agent cannot handle medical emergencies."
        ),
        "medical_boundary": (
            "ASTRIX Relay is strictly an appointment booking assistant and does not provide medical diagnoses, treatment plans, "
            "or prescription recommendations. Please consult directly with a qualified doctor during your scheduled appointment."
        ),
        "consent_notice": "By proceeding, you consent to appointment scheduling and data processing under clinic privacy policies.",
        "otp_message": "Your ASTRIX Relay verification code is: {otp}. Valid for 5 minutes. Do not share this code.",
        "booking_confirmed": "Your appointment is confirmed for {start_time} with {doctor_name} at {clinic_name}.",
        "reschedule_notice": "Your appointment with {doctor_name} has been rescheduled to {start_time}.",
        "cancellation_notice": "Your appointment has been cancelled. Refund status: {refund_status}.",
    },
    "hi": {
        "emergency": (
            "🚨 आपातकालीन सूचना: वर्णित लक्षणों के आधार पर, यह एक गंभीर चिकित्सीय आपात स्थिति हो सकती है। "
            "कृपया तुरंत आपातकालीन सेवाओं (112 / 102 / 108) पर कॉल करें या निकटतम अस्पताल के आपातकालीन कक्ष में जाएं। "
            "हमारा स्वचालित एजेंट आपात स्थिति के लिए नहीं है।"
        ),
        "medical_boundary": (
            "ASTRIX रिले केवल अपॉइंटमेंट बुकिंग सहायक है और चिकित्सीय निदान, उपचार या दवा की सलाह नहीं देता है। "
            "कृपया अपनी अपॉइंटमेंट के दौरान योग्य चिकित्सक से परामर्श लें।"
        ),
        "consent_notice": "आगे बढ़कर, आप क्लिनिक नीतियों के तहत अपॉइंटमेंट शेड्यूलिंग और डेटा प्रोसेसिंग के लिए सहमति देते हैं।",
        "otp_message": "आपका ASTRIX रिले सत्यापन कोड {otp} है। यह 5 मिनट के लिए वैध है। इसे किसी के साथ साझा न करें।",
        "booking_confirmed": "आपकी अपॉइंटमेंट {doctor_name} के साथ {clinic_name} में {start_time} के लिए पक्की हो गई है।",
        "reschedule_notice": "आपकी अपॉइंटमेंट {doctor_name} के साथ {start_time} पर पुनर्निर्धारित कर दी गई है।",
        "cancellation_notice": "आपकी अपॉइंटमेंट रद्द कर दी गई है। रिफंड स्थिति: {refund_status}।",
    },
    "kn": {
        # Structured for Kannada expansion
        "emergency": (
            "🚨 ತುರ್ತು ವೈದ್ಯಕೀಯ ಸೂಚನೆ: ದಯವಿಟ್ಟು ತಕ್ಷಣ ತುರ್ತು ಸೇವೆಗಳಿಗೆ (112 / 108) ಕರೆ ಮಾಡಿ ಅಥವಾ ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗೆ ಭೇಟಿ ನೀಡಿ."
        ),
        "medical_boundary": (
            "ASTRIX ರಿಲೇ ಕೇವಲ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಬುಕಿಂಗ್ ಸಹಾಯಕವಾಗಿದ್ದು ವೈದ್ಯಕೀಯ ಸಲಹೆ ನೀಡುವುದಿಲ್ಲ."
        ),
    },
}


class SafetyGuard:
    @staticmethod
    def inspect_message(text: str, lang: str = "en") -> Tuple[bool, Optional[str]]:
        """Inspects user input for medical emergencies and clinical boundaries.
        Returns: (is_interrupted, canned_response)
        """
        lower = text.lower()
        selected_lang = lang if lang in TEMPLATES else "en"

        for pattern in EMERGENCY_KEYWORDS:
            if re.search(pattern, lower):
                return True, TEMPLATES[selected_lang]["emergency"]

        for pattern in MEDICAL_ADVICE_KEYWORDS:
            if re.search(pattern, lower):
                return True, TEMPLATES[selected_lang]["medical_boundary"]

        return False, None
