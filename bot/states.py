from aiogram.fsm.state import State, StatesGroup


class Flow(StatesGroup):
    browsing = State()
    waiting_photo = State()
