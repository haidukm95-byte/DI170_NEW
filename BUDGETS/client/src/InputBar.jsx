import { useState } from "react";
import App from "./App";

function InputBar(){
    const [count, setCount] = useState(0);
    const [amount, setAmount] = useState('');

    return(
        <>
            <div className="hero">
                
                <input className='input' placeholder="amount to debit/credit" type='number' value={amount} onChange={(e)=>setAmount(e.target.value)}/>
                <button
                    type="button"
                    className="counter"
                    onClick={() => setCount((c) => c + Number(amount))}
                >
                Debit amount
                </button>
                <button
                    type="button"
                    className="counter"
                    onClick={() => setCount((c) => c - Number(amount))}
                >
                Credit amount
                </button>
                <p>Balance</p>
                <div className="progress-wrap">
                    <progress value={count} max={5000} />
                    <span className="progress-label">
                        {count === 0 ? 'No amount yet' : `${count} / 5000`}
                    </span>
                </div>
            </div>
        </>
    )
}

export default InputBar;