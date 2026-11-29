import importlib.util
import pathlib
import unittest

path = pathlib.Path(__file__).resolve().parents[1] / "scripts" / "verify-pilot-answers.py"
spec = importlib.util.spec_from_file_location("pilot_quality", path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class VoiceAcceptance(unittest.TestCase):
    def test_missing_amount_and_wrong_opt_out_fail_the_sample(self):
        call = dict(case="synthetic", expected={"budgetInr": 3500000}, stored={},
                    expectedOptOut=True, suppressed=False)
        result = module.evaluate([call])
        self.assertEqual((result["answerMismatches"], result["optOutMismatches"]), (1, 1))
        self.assertFalse(result["passed"])
        call.update(stored={"budgetInr": 3500000}, suppressed=True)
        self.assertTrue(module.evaluate([call])["passed"])
        with self.assertRaises(ValueError):
            module.evaluate([call, call])
